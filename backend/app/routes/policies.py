import re
import json
from datetime import date
from pathlib import Path
from uuid import uuid4

from flask import Blueprint, request, jsonify, current_app
from flask_jwt_extended import get_jwt_identity
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app import db
from app.models import Policy, Customer, CustomerDocument, PolicyAttachment, Adjuster, Claim, Task
from app.auth_utils import role_required
from app.customer_credentials import create_client_credentials
from app.services.customer_ocr_service import verify_customer_file
from werkzeug.utils import secure_filename

policies_bp = Blueprint("policies", __name__)

ALLOWED_POLICY_TYPES = {"Vehicle", "Health", "Travel", "Life", "Home"}
ALLOWED_STATUSES = {"Active", "Expired", "Pending", "Cancelled"}

def policy_to_dict(policy):
    return {
        "policy_id": policy.policy_id,
        "policy_number": policy.policy_number,
        "policy_name": policy.policy_name,
        "customer_id": policy.customer_id,
        "customer_code": policy.customer.customer_code if policy.customer else None,
        "customer_name": policy.customer_name,
        "policy_type": policy.policy_type,
        "policy_details": policy.policy_details or {},
        "coverage_amount": float(policy.coverage_amount),
        "start_date": policy.start_date.isoformat() if policy.start_date else None,
        "end_date": policy.end_date.isoformat() if policy.end_date else None,
        "status": policy.status
    }


def generate_policy_number():
    # Serialize number generation to prevent two requests choosing the same ID.
    db.session.execute(text("SELECT pg_advisory_xact_lock(714202611)"))

    numbers = db.session.query(Policy.policy_number).all()
    highest = 0

    for row in numbers:
        match = re.fullmatch(r"POL-(\d+)", row[0] or "")
        if match:
            highest = max(highest, int(match.group(1)))

    return f"POL-{highest + 1:04d}"


def validate_policy_data(data, creating=False):
    errors = []

    if creating and not data.get("customer_id"):
        errors.append("Select a customer.")

    if creating and not data.get("policy_type"):
        errors.append("Select a policy type.")

    if creating and not str(data.get("policy_name", "")).strip():
        errors.append("Policy name is required.")

    if "policy_name" in data and not str(data["policy_name"]).strip():
        errors.append("Policy name cannot be empty.")

    if creating and not data.get("coverage_amount"):
        errors.append("Coverage amount is required.")

    if creating and not data.get("start_date"):
        errors.append("Start date is required.")

    if creating and not data.get("end_date"):
        errors.append("End date is required.")

    if "policy_type" in data and data["policy_type"] not in ALLOWED_POLICY_TYPES:
        errors.append("Policy type must be Vehicle, Health, Travel, Life, or Home.")

    if "status" in data and data["status"] not in ALLOWED_STATUSES:
        errors.append("Invalid policy status.")

    if "policy_details" in data and not isinstance(data["policy_details"], dict):
        errors.append("Policy details must be an object.")

    return errors


class DocumentVerificationError(ValueError):
    def __init__(self, document_type, status, failed_fields):
        self.document_type = document_type
        self.status = status
        self.failed_fields = failed_fields
        super().__init__("Customer document verification failed.")


@policies_bp.route("/bulk", methods=["POST"])
@role_required("Admin", "Adjuster")
def create_bulk_policies():
    saved_paths = []

    customer_document_fields = {
        "aadhaar": "customer_aadhaar"
    }

    policy_document_fields = {
        "Vehicle": {
            "driving_license": "driving_license",
            "vehicle_image": "vehicle_image"
        },
    }

    image_extensions = {".jpg", ".jpeg", ".png", ".webp"}
    document_extensions = image_extensions | {".pdf"}

    def get_upload(field, allowed_extensions, required=True):
        uploaded = request.files.get(field)

        if not uploaded or not uploaded.filename:
            if required:
                raise ValueError(f"Required document missing: {field}")
            return None

        original = secure_filename(uploaded.filename)
        extension = Path(original).suffix.lower()

        if extension not in allowed_extensions:
            raise ValueError(f"Unsupported file type for {field}")

        uploaded.stream.seek(0, 2)
        size = uploaded.stream.tell()
        uploaded.stream.seek(0)

        maximum = 10 * 1024 * 1024 if extension == ".pdf" else 5 * 1024 * 1024

        if size == 0 or size > maximum:
            raise ValueError(f"File size is invalid for {field}")

        return uploaded, original, extension

    try:
        customer_mode = request.form.get("customer_mode", "existing")
        policies_data = json.loads(request.form.get("policies", "[]"))
        if not isinstance(policies_data, list) or not policies_data:
            return jsonify({"error": "Add at least one policy."}), 400

        if customer_mode not in {"new", "existing"}:
            return jsonify({"error": "Invalid customer selection."}), 400

        customer_data = {}

        if customer_mode == "new":
            customer_data = json.loads(request.form.get("customer", "{}"))

            if not isinstance(customer_data, dict):
                return jsonify({"error": "Invalid customer information."}), 400

            customer_data["customer_name"] = str(
                customer_data.get("customer_name", "")
            ).strip()

            if not customer_data["customer_name"]:
                return jsonify({"error": "Customer name is required."}), 400

        else:
            try:
                customer_id = int(request.form.get("customer_id", ""))
            except (ValueError, TypeError):
                return jsonify({"error": "Select a valid customer."}), 400

            customer = db.session.get(Customer, customer_id)

            if not customer:
                return jsonify({"error": "Customer not found."}), 404

        # Validate shared customer documents before database changes.
        customer_uploads = {}

        for document_type, field in customer_document_fields.items():
            uploaded = get_upload(
                field,
                document_extensions,
                required=(customer_mode == "new")
            )
            if uploaded:
                customer_uploads[document_type] = uploaded

        # Validate policy fields and individual documents.
        prepared_policies = []

        for index, item in enumerate(policies_data):
            if not isinstance(item, dict):
                raise ValueError(f"Invalid policy data at position {index + 1}")

            # Generate policy name automatically from the selected policy type.
            policy_type = str(item.get("policy_type") or "").strip()
            if policy_type:
                item["policy_name"] = f"{policy_type} Policy"

            # Customer is validated once at the top level in bulk mode.
            errors = [
                error for error in validate_policy_data(item, creating=True)
                if error != "Select a customer."
            ]

            if errors:
                raise ValueError(
                    f"Policy {index + 1}: {' '.join(errors)}"
                )

            coverage = float(item["coverage_amount"])
            if coverage <= 0:
                raise ValueError("Coverage amount must be greater than zero.")

            start = date.fromisoformat(item["start_date"])
            end = date.fromisoformat(item["end_date"])

            if end < start:
                raise ValueError("Policy end date cannot be before start date.")

            item["policy_details"] = item.get("policy_details") or {}

            if not isinstance(item["policy_details"], dict):
                raise ValueError("Policy details must be an object.")

            details = item["policy_details"]
            marital_status = details.get("marital_status")

            if marital_status not in {"Married", "Unmarried"}:
                raise ValueError(
                    f"Policy {index + 1}: Select Married or Unmarried."
                )

            if details.get("marital_gender") not in {
                "Male", "Female", "Transgender", "Other"
            }:
                raise ValueError(
                    f"Policy {index + 1}: Select a valid Gender."
                )

            if marital_status == "Married":
                if not str(details.get("spouse_name") or "").strip():
                    raise ValueError(
                        f"Policy {index + 1}: Spouse Name is required."
                    )

                mobile = str(details.get("marital_mobile_number") or "").strip()
                if not re.fullmatch(r"\d{10}", mobile):
                    raise ValueError(
                        f"Policy {index + 1}: Enter a valid 10-digit Mobile Number."
                    )

            else:
                if not str(details.get("person_name") or "").strip():
                    raise ValueError(
                        f"Policy {index + 1}: Person Name is required."
                    )

                if not str(details.get("relationship") or "").strip():
                    raise ValueError(
                        f"Policy {index + 1}: Relationship is required."
                    )

            required_documents = {}

            for attachment_type, field in policy_document_fields.get(
                item["policy_type"], {}
            ).items():
                required_documents[attachment_type] = get_upload(
                    f"policy_{index}_{field}",
                    document_extensions
                )

            required_documents["marital_aadhaar"] = get_upload(
                f"policy_{index}_marital_aadhaar",
                document_extensions
            )

            prepared_policies.append({
                "data": item,
                "coverage": coverage,
                "start": start,
                "end": end,
                "documents": required_documents
            })

        # Save files and database records.
        upload_root = Path(__file__).resolve().parents[2] / "uploads"

        if customer_mode == "new":
            customer = Customer(
                customer_code="TEMP",
                customer_name=customer_data["customer_name"],
                email=(customer_data.get("email") or "").strip() or None,
                phone=(customer_data.get("phone") or "").strip() or None,
                address=(customer_data.get("address") or "").strip() or None
            )
            db.session.add(customer)
            db.session.flush()
            customer.customer_code = f"CUST-{customer.customer_id:04d}"

        # Verify every newly selected customer document before saving.
                # Verify every newly selected customer document before saving.
        for document_type, (uploaded, original, extension) in customer_uploads.items():
            verification = verify_customer_file(
                customer.customer_id,
                document_type,
                uploaded
            )

            status = verification.get("overall_status")

            if document_type == "aadhaar":
                name_result = verification.get("name_verification") or {}
                address_result = verification.get("address_verification") or {}

                # Aadhaar name must match.
                if name_result.get("status") != "Match":
                    raise DocumentVerificationError(
                        document_type="aadhaar",
                        status="Mismatch",
                        failed_fields=[{
                            "field": "name",
                            "status": name_result.get("status", "Mismatch"),
                            "score": name_result.get("score"),
                        }],
                    )

                # Address mismatch is allowed as a warning.
                if address_result.get("status") == "Mismatch":
                    print(
                        "WARNING: Aadhaar address mismatch allowed. "
                        f"Score: {address_result.get('score')}"
                    )
                elif address_result.get("status") != "Match":
                    raise ValueError(
                        "Aadhaar address requires manual review."
                    )

            elif status != "Match":
                raise ValueError(
                    f"{document_type.replace('_', ' ').title()} verification "
                    f"status is {status or 'Unknown'}. Only Match is accepted."
                )

            uploaded.stream.seek(0)

        credentials = None
        if customer_mode == "new":
            credentials = create_client_credentials(customer)

        created_policies = []

        # Update only documents that were actually selected for replacement.
        customer_folder = upload_root / "customers" / str(customer.customer_id)
        customer_folder.mkdir(parents=True, exist_ok=True)

        for document_type, (uploaded, original, extension) in customer_uploads.items():
            stored = f"{uuid4().hex}{extension}"
            destination = customer_folder / stored
            uploaded.stream.seek(0)
            uploaded.save(destination)
            saved_paths.append(destination)

            existing_document = CustomerDocument.query.filter_by(
                customer_id=customer.customer_id,
                document_type=document_type
            ).first()

            if existing_document:
                existing_document.original_filename = original
                existing_document.stored_filename = stored
                existing_document.mime_type = (
                    uploaded.mimetype or "application/octet-stream"
                )
            else:
                db.session.add(CustomerDocument(
                    customer_id=customer.customer_id,
                    document_type=document_type,
                    original_filename=original,
                    stored_filename=stored,
                    mime_type=uploaded.mimetype or "application/octet-stream"
                ))

        for prepared in prepared_policies:
            item = prepared["data"]

            policy = Policy(
                policy_number=generate_policy_number(),
                customer_id=customer.customer_id,
                customer_name=customer.customer_name,
                policy_name=str(item["policy_name"]).strip(),
                policy_type=item["policy_type"],
                policy_details=item["policy_details"],
                coverage_amount=prepared["coverage"],
                start_date=prepared["start"],
                end_date=prepared["end"],
                status=item.get("status", "Active")
            )

            db.session.add(policy)
            db.session.flush()

            created_policies.append(policy)

            if prepared["documents"]:
                policy_folder = upload_root / "policies" / str(policy.policy_id)
                policy_folder.mkdir(parents=True, exist_ok=True)

                for attachment_type, (uploaded, original, extension) in prepared["documents"].items():
                    stored = f"{uuid4().hex}{extension}"
                    destination = policy_folder / stored
                    uploaded.save(destination)
                    saved_paths.append(destination)

                    db.session.add(PolicyAttachment(
                        policy_id=policy.policy_id,
                        attachment_type=attachment_type,
                        original_filename=original,
                        stored_filename=stored,
                        mime_type=uploaded.mimetype or "application/octet-stream"
                    ))

        db.session.commit()

        return jsonify({
            "message": "Customer and policies saved successfully.",
            "customer": {
                "customer_id": customer.customer_id,
                "customer_code": customer.customer_code,
                "customer_name": customer.customer_name
            },
            "credentials": credentials,
            "policies": [
                {
                    "policy_id": policy.policy_id,
                    "policy_number": policy.policy_number,
                    "policy_type": policy.policy_type
                }
                for policy in created_policies
            ]
        }), 201

    except DocumentVerificationError as error:
        db.session.rollback()

        for file_path in saved_paths:
            file_path.unlink(missing_ok=True)

        return jsonify({
            "error": "Customer document verification failed.",
            "document_type": error.document_type,
            "verification_status": error.status,
            "failed_fields": error.failed_fields,
        }), 400

    except (ValueError, TypeError, KeyError, json.JSONDecodeError) as error:
        db.session.rollback()

        for file_path in saved_paths:
            file_path.unlink(missing_ok=True)

        return jsonify({"error": str(error)}), 400

    except Exception:
        db.session.rollback()

        for file_path in saved_paths:
            file_path.unlink(missing_ok=True)

        current_app.logger.exception("Unable to save customer and policies")
        return jsonify({"error": "Unable to save customer and policies."}), 500


@policies_bp.route("/", methods=["GET"])
@role_required("Admin", "Manager", "Adjuster")
def get_policies():
    user_id = int(get_jwt_identity())

    if request.method == "GET":
        from flask_jwt_extended import get_jwt

        role = get_jwt().get("role")

        if role == "Adjuster":
            policies = (
                Policy.query
                .join(Claim, Claim.policy_id == Policy.policy_id)
                .join(Task, Task.claim_id == Claim.claim_id)
                .join(Adjuster, Adjuster.adjuster_id == Task.adjuster_id)
                .filter(Adjuster.user_id == user_id)
                .distinct()
                .order_by(Policy.policy_id)
                .all()
            )
        else:
            policies = Policy.query.order_by(Policy.policy_id).all()

    return jsonify([policy_to_dict(p) for p in policies]), 200


@policies_bp.route("/<int:policy_id>", methods=["GET"])
@role_required("Admin", "Manager", "Adjuster")
def get_policy(policy_id):
    policy = db.session.get(Policy, policy_id)

    if not policy:
        return jsonify({"error": "Policy not found"}), 404

    from flask_jwt_extended import get_jwt

    user_id = int(get_jwt_identity())
    role = get_jwt().get("role")

    if role == "Adjuster":
        assigned_policy = (
            Policy.query
            .join(Claim, Claim.policy_id == Policy.policy_id)
            .join(Task, Task.claim_id == Claim.claim_id)
            .join(Adjuster, Adjuster.adjuster_id == Task.adjuster_id)
            .filter(
                Policy.policy_id == policy_id,
                Adjuster.user_id == user_id
            )
            .first()
        )

        if not assigned_policy:
            return jsonify({"error": "Policy not found"}), 404

    return jsonify(policy_to_dict(policy)), 200


@policies_bp.route("/", methods=["POST"])
@role_required("Admin", "Adjuster")
def create_policy():
    data = request.get_json(silent=True) or {}

    errors = validate_policy_data(data, creating=True)
    if errors:
        return jsonify({"error": "Validation failed", "details": errors}), 400

    try:
        customer = db.session.get(Customer, int(data["customer_id"]))
        if not customer:
            return jsonify({"error": "Customer not found"}), 404

        coverage = float(data["coverage_amount"])
        if coverage <= 0:
            return jsonify({"error": "Coverage amount must be greater than zero"}), 400

        start_date = date.fromisoformat(data["start_date"])
        end_date = date.fromisoformat(data["end_date"])

        if end_date < start_date:
            return jsonify({"error": "End date cannot be before start date"}), 400

        policy = Policy(
            policy_number=generate_policy_number(),
            customer_id=customer.customer_id,
            customer_name=customer.customer_name,
            policy_name=data["policy_name"].strip(),
            policy_type=data["policy_type"],
            policy_details=data.get("policy_details") or {},
            coverage_amount=coverage,
            start_date=start_date,
            end_date=end_date,
            status=data.get("status", "Active")
        )

        db.session.add(policy)
        db.session.commit()

        return jsonify({
            "message": "Policy created successfully",
            "policy": policy_to_dict(policy)
        }), 201

    except (ValueError, TypeError, KeyError):
        db.session.rollback()
        return jsonify({"error": "Invalid customer, coverage amount, or date format"}), 400
    except IntegrityError:
        db.session.rollback()
        return jsonify({"error": "Policy number or database constraint conflict"}), 409
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Unable to create policy"}), 500


@policies_bp.route("/<int:policy_id>", methods=["PUT"])
@role_required("Admin")
def update_policy(policy_id):
    policy = db.session.get(Policy, policy_id)

    if not policy:
        return jsonify({"error": "Policy not found"}), 404

    data = request.get_json(silent=True) or {}
    errors = validate_policy_data(data)

    if errors:
        return jsonify({"error": "Validation failed", "details": errors}), 400

    try:
        if "customer_id" in data:
            customer = db.session.get(Customer, int(data["customer_id"]))
            if not customer:
                return jsonify({"error": "Customer not found"}), 404
            policy.customer_id = customer.customer_id
            policy.customer_name = customer.customer_name

        if "policy_name" in data:
            policy.policy_name = data["policy_name"].strip()

        if "policy_type" in data:
            policy.policy_type = data["policy_type"]

        if "policy_details" in data:
            policy.policy_details = data["policy_details"]

        if "coverage_amount" in data:
            amount = float(data["coverage_amount"])
            if amount <= 0:
                return jsonify({"error": "Coverage amount must be greater than zero"}), 400
            policy.coverage_amount = amount

        if "start_date" in data:
            policy.start_date = date.fromisoformat(data["start_date"])

        if "end_date" in data:
            policy.end_date = date.fromisoformat(data["end_date"])

        if policy.start_date and policy.end_date and policy.end_date < policy.start_date:
            return jsonify({"error": "End date cannot be before start date"}), 400

        if "status" in data:
            policy.status = data["status"]

        db.session.commit()

        return jsonify({
            "message": "Policy updated successfully",
            "policy": policy_to_dict(policy)
        }), 200

    except (ValueError, TypeError):
        db.session.rollback()
        return jsonify({"error": "Invalid amount, customer, or date format"}), 400
    except IntegrityError:
        db.session.rollback()
        return jsonify({"error": "Database constraint conflict"}), 409
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Unable to update policy"}), 500


@policies_bp.route("/<int:policy_id>", methods=["DELETE"])
@role_required("Admin")
def delete_policy(policy_id):
    policy = db.session.get(Policy, policy_id)

    if not policy:
        return jsonify({"error": "Policy not found"}), 404

    try:
        related_claims = db.session.execute(
            text("SELECT COUNT(*) FROM claims WHERE policy_id = :policy_id"),
            {"policy_id": policy_id}
        ).scalar()

        if related_claims > 0:
            return jsonify({
                "error": "Policy cannot be deleted",
                "reason": "Claims are linked to this policy",
                "related_claims": related_claims
            }), 409

        db.session.delete(policy)
        db.session.commit()

        return jsonify({
            "message": "Policy deleted successfully",
            "policy_id": policy_id
        }), 200

    except Exception:
        db.session.rollback()
        return jsonify({"error": "Unable to delete policy"}), 500
