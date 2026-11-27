from flask import Blueprint, request, jsonify, current_app, send_from_directory
from flask_jwt_extended import get_jwt_identity
from app import db
from app.models import Claim, Task, Adjuster, User, Policy, ClaimAttachment

from app.auth_utils import role_required
from datetime import date
import json
from pathlib import Path
from uuid import uuid4
from werkzeug.utils import secure_filename

claims_bp = Blueprint("claims", __name__)


def current_role():
    user = User.query.filter_by(
        user_id=int(get_jwt_identity())
    ).first()
    return user.role if user else None


def assigned_claim_query(user_id):
    return Claim.query.join(
        Task, Claim.claim_id == Task.claim_id
    ).join(
        Adjuster, Task.adjuster_id == Adjuster.adjuster_id
    ).filter(
        Adjuster.user_id == user_id
    ).distinct()


def generate_claim_number():
    # Serialize ID generation to avoid concurrent duplicate IDs.
    db.session.execute(db.text("SELECT pg_advisory_xact_lock(714202612)"))
    existing = db.session.execute(
        db.text("""
            SELECT COALESCE(
                MAX((regexp_match(claim_number, '^CLM-([0-9]+)$'))[1]::bigint),
                9000
            )
            FROM claims
            WHERE claim_number ~ '^CLM-[0-9]+$'
        """)
    ).scalar()
    return f"CLM-{int(existing) + 1}"


def claim_to_dict(claim):
    policy = db.session.get(Policy, claim.policy_id)
    return {
        "claim_id": claim.claim_id,
        "claim_number": claim.claim_number,
        "policy_id": claim.policy_id,
        "customer_id": policy.customer_id if policy else None,
        "customer_name": policy.customer_name if policy else None,
        "incident_date": claim.incident_date.isoformat() if claim.incident_date else None,
        "filed_date": claim.filed_date.isoformat() if claim.filed_date else None,
        "claim_amount": float(claim.claim_amount),
        "description": claim.description,
        "status": claim.status,
        "attachments": [
            {
                "attachment_id": item.attachment_id,
                "attachment_type": item.attachment_type,
                "original_filename": item.original_filename,
                "mime_type": item.mime_type
            }
            for item in ClaimAttachment.query.filter_by(
                claim_id=claim.claim_id
            ).order_by(ClaimAttachment.attachment_id).all()
        ]
    }


@claims_bp.route("/", methods=["GET"])
@role_required("Admin", "Adjuster", "Claims")
def get_claims():
    if current_role() == "Adjuster":
        claims = assigned_claim_query(int(get_jwt_identity())).order_by(
            Claim.claim_id
        ).all()
    else:
        claims = Claim.query.order_by(Claim.claim_id).all()

    return jsonify([claim_to_dict(c) for c in claims]), 200


@claims_bp.route("/<int:claim_id>", methods=["GET"])
@role_required("Admin", "Adjuster", "Claims")
def get_claim(claim_id):
    if current_role() == "Adjuster":
        claim = assigned_claim_query(int(get_jwt_identity())).filter(
            Claim.claim_id == claim_id
        ).first()
    else:
        claim = db.session.get(Claim, claim_id)

    if not claim:
        return jsonify({"error": "Claim not found"}), 404

    return jsonify(claim_to_dict(claim)), 200


@claims_bp.route("/", methods=["POST"])
@role_required("Admin")
def create_claim():
    data = request.form.to_dict() if request.form else request.get_json(silent=True)

    if not data:
        return jsonify({"error": "Claim data is required"}), 400

    try:
        raw_ids = data.get("policy_ids")
        if raw_ids:
            policy_ids = json.loads(raw_ids)
        elif data.get("policy_id"):
            policy_ids = [data["policy_id"]]
        else:
            policy_ids = []

        policy_ids = [int(value) for value in policy_ids]
        if not policy_ids:
            return jsonify({"error": "Please select at least one policy"}), 400
        if len(policy_ids) != len(set(policy_ids)):
            return jsonify({"error": "Duplicate policies are not allowed"}), 400

        raw_details = data.get("policy_claim_details")
        if raw_details:
            details_list = json.loads(raw_details)
            details_by_policy = {
                int(item["policy_id"]): item for item in details_list
            }
        else:
            # Backward compatibility with the previous single/shared-details form.
            details_by_policy = {
                policy_id: {
                    "incident_date": data.get("incident_date"),
                    "filed_date": data.get("filed_date"),
                    "claim_amount": data.get("claim_amount"),
                    "description": data.get("description"),
                    "status": data.get("status", "Submitted")
                }
                for policy_id in policy_ids
            }

        for policy_id in policy_ids:
            details = details_by_policy.get(policy_id)
            if not details:
                return jsonify({"error": f"Claim details are missing for policy {policy_id}"}), 400
            if not details.get("incident_date"):
                return jsonify({"error": f"Incident date is required for policy {policy_id}"}), 400
            if not details.get("claim_amount"):
                return jsonify({"error": f"Claim amount is required for policy {policy_id}"}), 400
            if float(details["claim_amount"]) <= 0:
                return jsonify({"error": f"Claim amount must be greater than zero for policy {policy_id}"}), 400

        policies = [db.session.get(Policy, policy_id) for policy_id in policy_ids]
        if any(policy is None for policy in policies):
            return jsonify({"error": "One or more selected policies were not found"}), 404

        allowed_images = {".jpg", ".jpeg", ".png", ".webp"}
        upload_root = Path(__file__).resolve().parents[2] / "uploads" / "claims"
        saved_paths = []
        created_claims = []

        try:
            # Validate all policy evidence before saving any claim.
            evidence_by_policy = {}
            for policy_id, policy in zip(policy_ids, policies):
                policy_type = (policy.policy_type or "").strip()
                optional_fields = []

                if policy_type == "Vehicle":
                    fields = ["vehicle_damage_1", "vehicle_damage_2"]
                elif policy_type == "Health":
                    fields = ["medical_image_1", "medical_image_2", "medical_report"]
                    optional_fields = ["medical_bills", "discharge_summary"]
                else:
                    fields = []

                evidence = []
                for field in fields + optional_fields:
                    upload_key = f"policy_{policy_id}_{field}"
                    uploaded = request.files.get(upload_key)

                    # Backward compatibility for the old single-policy form.
                    if not uploaded and len(policy_ids) == 1:
                        uploaded = request.files.get(field)

                    if not uploaded or not uploaded.filename:
                        if field in optional_fields:
                            continue
                        return jsonify({"error": f"Please upload {field.replace('_', ' ')} for policy {policy_id}"}), 400

                    extension = Path(uploaded.filename).suffix.lower()
                    allowed = allowed_images | (
                        {".pdf"} if field in {
                            "medical_report",
                            "medical_bills",
                            "discharge_summary"
                        } else set()
                    )
                    if extension not in allowed:
                        return jsonify({"error": f"Invalid file type for {field}"}), 400

                    expected_mimes = {
                        ".jpg": "image/jpeg",
                        ".jpeg": "image/jpeg",
                        ".png": "image/png",
                        ".webp": "image/webp",
                        ".pdf": "application/pdf"
                    }
                    if uploaded.mimetype != expected_mimes[extension]:
                        return jsonify({"error": f"Invalid file content type for {field}"}), 400

                    limit = 10 * 1024 * 1024 if extension == ".pdf" else 5 * 1024 * 1024
                    uploaded.stream.seek(0, 2)
                    size = uploaded.stream.tell()
                    uploaded.stream.seek(0)
                    if size > limit:
                        return jsonify({"error": f"{field} exceeds the file size limit"}), 400

                    evidence.append((field, uploaded))

                evidence_by_policy[policy_id] = evidence

            # Create one claim record for each selected policy.
            for policy_id in policy_ids:
                details = details_by_policy[policy_id]
                new_claim = Claim(
                    claim_number=generate_claim_number(),
                    policy_id=policy_id,
                    incident_date=date.fromisoformat(details["incident_date"]),
                    filed_date=date.fromisoformat(details["filed_date"]) if details.get("filed_date") else None,
                    claim_amount=float(details["claim_amount"]),
                    description=details.get("description"),
                    status=details.get("status") or "Submitted"
                )
                db.session.add(new_claim)
                db.session.flush()
                created_claims.append(new_claim)

                evidence = evidence_by_policy[policy_id]
                if evidence:
                    claim_folder = upload_root / str(new_claim.claim_id)
                    claim_folder.mkdir(parents=True, exist_ok=True)

                    for field, uploaded in evidence:
                        original = secure_filename(uploaded.filename) or "upload"
                        extension = Path(original).suffix.lower()
                        stored = f"{uuid4().hex}{extension}"
                        destination = claim_folder / stored
                        uploaded.save(destination)
                        saved_paths.append(destination)

                        db.session.add(ClaimAttachment(
                            claim_id=new_claim.claim_id,
                            attachment_type=field,
                            original_filename=original,
                            stored_filename=stored,
                            mime_type=uploaded.mimetype
                        ))

            db.session.commit()
            return jsonify({
                "message": f"{len(created_claims)} claim record(s) created successfully",
                "claims": [
                    {"claim_id": claim.claim_id, "claim_number": claim.claim_number,
                     "policy_id": claim.policy_id}
                    for claim in created_claims
                ]
            }), 201

        except Exception:
            db.session.rollback()
            for file_path in saved_paths:
                file_path.unlink(missing_ok=True)
            raise

    except (ValueError, TypeError, json.JSONDecodeError):
        db.session.rollback()
        return jsonify({"error": "Invalid policy selection, claim amount or date format"}), 400
    except Exception:
        db.session.rollback()
        current_app.logger.exception("Unable to create claim")
        return jsonify({"error": "Unable to create claim"}), 500




# CLIENT: SUBMIT AN ONLINE CLAIM FOR OWNED POLICY
@claims_bp.route("/client", methods=["POST"])
@role_required("Client")
def submit_client_claim():
    try:
        user_id = int(get_jwt_identity())
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid user identity"}), 401

    client = db.session.get(User, user_id)

    if not client or not client.customer_id:
        return jsonify({
            "error": "Your login is not linked to a customer account"
        }), 403

    data = request.form

    try:
        policy_id = int(data.get("policy_id", ""))
        incident_date = date.fromisoformat(data.get("incident_date", ""))
        claim_amount = float(data.get("claim_amount", ""))
    except (ValueError, TypeError):
        return jsonify({
            "error": "Please provide a valid policy, incident date and claim amount"
        }), 400

    if claim_amount <= 0:
        return jsonify({"error": "Claim amount must be greater than zero"}), 400

    if incident_date > date.today():
        return jsonify({"error": "Incident date cannot be in the future"}), 400

    policy = Policy.query.filter_by(
        policy_id=policy_id,
        customer_id=client.customer_id
    ).first()

    if not policy:
        return jsonify({
            "error": "Selected policy does not belong to your account"
        }), 403

    description = (data.get("description") or "").strip()

    if not description:
        return jsonify({"error": "Claim description is required"}), 400

    policy_type = (policy.policy_type or "").strip()

    if policy_type == "Vehicle":
        fields = ["vehicle_damage_1", "vehicle_damage_2"]
    elif policy_type == "Health":
        fields = ["medical_image_1", "medical_image_2", "medical_report"]
    else:
        fields = []

    allowed_images = {".jpg", ".jpeg", ".png", ".webp"}
    expected_mimes = {
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".webp": "image/webp",
        ".pdf": "application/pdf"
    }

    evidence = []

    for field in fields:
        uploaded = request.files.get(field)

        if not uploaded or not uploaded.filename:
            return jsonify({
                "error": f"Please upload {field.replace('_', ' ')}"
            }), 400

        original = secure_filename(uploaded.filename) or "upload"
        extension = Path(original).suffix.lower()

        allowed = allowed_images | (
            {".pdf"} if field == "medical_report" else set()
        )

        if extension not in allowed:
            return jsonify({"error": f"Invalid file type for {field}"}), 400

        if uploaded.mimetype != expected_mimes[extension]:
            return jsonify({
                "error": f"Invalid file content type for {field}"
            }), 400

        limit = (
            10 * 1024 * 1024
            if extension == ".pdf"
            else 5 * 1024 * 1024
        )

        uploaded.stream.seek(0, 2)
        size = uploaded.stream.tell()
        uploaded.stream.seek(0)

        if size > limit:
            return jsonify({
                "error": f"{field} exceeds the file size limit"
            }), 400

        evidence.append((field, uploaded, original, extension))

    upload_root = (
        Path(__file__).resolve().parents[2] / "uploads" / "claims"
    )
    saved_paths = []

    try:
        new_claim = Claim(
            claim_number=generate_claim_number(),
            policy_id=policy.policy_id,
            incident_date=incident_date,
            filed_date=date.today(),
            claim_amount=claim_amount,
            description=description,
            status="Submitted"
        )

        db.session.add(new_claim)
        db.session.flush()

        if evidence:
            claim_folder = upload_root / str(new_claim.claim_id)
            claim_folder.mkdir(parents=True, exist_ok=True)

            for field, uploaded, original, extension in evidence:
                stored = f"{uuid4().hex}{extension}"
                destination = claim_folder / stored

                uploaded.save(destination)
                saved_paths.append(destination)

                db.session.add(ClaimAttachment(
                    claim_id=new_claim.claim_id,
                    attachment_type=field,
                    original_filename=original,
                    stored_filename=stored,
                    mime_type=uploaded.mimetype
                ))

        db.session.commit()

        return jsonify({
            "message": "Claim submitted successfully",
            "claim": {
                "claim_id": new_claim.claim_id,
                "claim_number": new_claim.claim_number,
                "policy_id": new_claim.policy_id,
                "status": new_claim.status
            }
        }), 201

    except Exception:
        db.session.rollback()

        for file_path in saved_paths:
            file_path.unlink(missing_ok=True)

        current_app.logger.exception("Unable to submit client claim")
        return jsonify({"error": "Unable to submit claim"}), 500

@claims_bp.route("/<int:claim_id>", methods=["PUT"])
@role_required("Admin")
def update_claim(claim_id):
    claim = db.session.get(Claim, claim_id)

    if not claim:
        return jsonify({"error": "Claim not found"}), 404

    data = request.get_json(silent=True)
    if not data:
        return jsonify({"error": "JSON data is required"}), 400

    try:
        if "claim_number" in data:
            claim.claim_number = data["claim_number"]
        if "policy_id" in data:
            claim.policy_id = int(data["policy_id"])
        if "incident_date" in data:
            claim.incident_date = date.fromisoformat(data["incident_date"])
        if "filed_date" in data:
            claim.filed_date = date.fromisoformat(data["filed_date"]) if data["filed_date"] else None
        if "claim_amount" in data:
            claim.claim_amount = float(data["claim_amount"])
        if "description" in data:
            claim.description = data["description"]
        if "status" in data:
            claim.status = data["status"]

        db.session.commit()
        return jsonify({
            "message": "Claim updated successfully",
            "claim_id": claim.claim_id,
            "claim_number": claim.claim_number
        }), 200
    except (ValueError, TypeError):
        db.session.rollback()
        return jsonify({"error": "Invalid claim data"}), 400
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Unable to update claim"}), 500


@claims_bp.route("/<int:claim_id>", methods=["DELETE"])
@role_required("Admin")
def delete_claim(claim_id):
    claim = db.session.get(Claim, claim_id)

    if not claim:
        return jsonify({"error": "Claim not found"}), 404

    try:
        task_count = db.session.execute(
            db.text("SELECT COUNT(*) FROM tasks WHERE claim_id = :id"),
            {"id": claim_id}
        ).scalar()

        payment_count = db.session.execute(
            db.text("SELECT COUNT(*) FROM payments WHERE claim_id = :id"),
            {"id": claim_id}
        ).scalar()

        if task_count > 0 or payment_count > 0:
            return jsonify({
                "error": "Claim cannot be deleted",
                "reason": "Related task or payment records exist",
                "related_tasks": task_count,
                "related_payments": payment_count
            }), 409

        db.session.delete(claim)
        db.session.commit()
        return jsonify({
            "message": "Claim deleted successfully",
            "claim_id": claim_id
        }), 200
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Unable to delete claim"}), 500


@claims_bp.route("/<int:claim_id>/attachments/<int:attachment_id>", methods=["GET"])
@role_required("Admin", "Adjuster", "Claims", "Payment")
def download_claim_attachment(claim_id, attachment_id):
    attachment = ClaimAttachment.query.filter_by(
        attachment_id=attachment_id,
        claim_id=claim_id
    ).first()

    if not attachment:
        return jsonify({"error": "Attachment not found"}), 404

    folder = Path(__file__).resolve().parents[2] / "uploads" / "claims" / str(claim_id)
    return send_from_directory(
        str(folder),
        attachment.stored_filename,
        as_attachment=True,
        download_name=attachment.original_filename
    )


@claims_bp.route("/<int:claim_id>/done", methods=["POST"])
@role_required("Admin", "Claims")
def mark_claim_done(claim_id):
    claim = db.session.get(Claim, claim_id)

    if not claim:
        return jsonify({"error": "Claim not found"}), 404

    try:
        existing_task = Task.query.filter_by(claim_id=claim_id).first()

        if existing_task:
            return jsonify({
                "message": "Claim is already assigned",
                "adjuster_id": existing_task.adjuster_id,
                "task_id": existing_task.task_id
            }), 200

        adjusters = Adjuster.query.filter(
            Adjuster.active.is_(True),
            Adjuster.user_id.isnot(None)
        ).all()

        if not adjusters:
            return jsonify({
                "error": "No active adjuster with a linked login account is available."
            }), 409

        # Assign to the active adjuster with the fewest tasks.
        adjuster = min(
            adjusters,
            key=lambda a: (
                Task.query.filter_by(adjuster_id=a.adjuster_id).count(),
                a.adjuster_id
            )
        )

        task = Task(
            claim_id=claim.claim_id,
            adjuster_id=adjuster.adjuster_id,
            title=f"Review claim {claim.claim_number}",
            description=claim.description or f"Review and process claim {claim.claim_number}",
            due_date=date.today(),
            priority="Normal",
            status="Assigned"
        )

        claim.status = "Assigned"
        db.session.add(task)
        db.session.commit()

        return jsonify({
            "message": "Claim assigned successfully",
            "claim_number": claim.claim_number,
            "task_id": task.task_id,
            "adjuster_id": adjuster.adjuster_id
        }), 200

    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 500
