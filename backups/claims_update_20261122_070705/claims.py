from flask import Blueprint, request, jsonify, current_app, send_from_directory
from flask_jwt_extended import get_jwt_identity
from app import db
from app.models import Claim, Task, Adjuster, User, Policy, ClaimAttachment

from app.auth_utils import role_required
from datetime import date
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
    return {
        "claim_id": claim.claim_id,
        "claim_number": claim.claim_number,
        "policy_id": claim.policy_id,
        "customer_id": db.session.query(Policy.customer_id).filter(
            Policy.policy_id == claim.policy_id
        ).scalar(),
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
@role_required("Admin", "Adjuster")
def get_claims():
    if current_role() == "Adjuster":
        claims = assigned_claim_query(int(get_jwt_identity())).order_by(
            Claim.claim_id
        ).all()
    else:
        claims = Claim.query.order_by(Claim.claim_id).all()

    return jsonify([claim_to_dict(c) for c in claims]), 200


@claims_bp.route("/<int:claim_id>", methods=["GET"])
@role_required("Admin", "Adjuster")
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

    required_fields = ["policy_id", "incident_date", "claim_amount"]
    missing = [field for field in required_fields if not data.get(field)]

    if missing:
        return jsonify({
            "error": "Missing required fields",
            "missing_fields": missing
        }), 400

    policy = db.session.get(Policy, int(data["policy_id"]))
    if not policy:
        return jsonify({"error": "Selected policy was not found"}), 404

    upload_fields = {
        "Vehicle": ["vehicle_damage_1", "vehicle_damage_2"],
        "Health": ["medical_image_1", "medical_image_2", "medical_report"]
    }
    policy_type = (policy.policy_type or "").strip()
    required_uploads = upload_fields.get(policy_type, [])

    allowed_images = {".jpg", ".jpeg", ".png", ".webp"}
    upload_root = Path(__file__).resolve().parents[2] / "uploads" / "claims"
    saved_paths = []

    try:
        # Validate every required upload before creating the claim.
        for field in required_uploads:
            uploaded = request.files.get(field)
            if not uploaded or not uploaded.filename:
                return jsonify({"error": f"Please upload {field.replace('_', ' ')}"}), 400

            extension = Path(uploaded.filename).suffix.lower()
            allowed = allowed_images | ({".pdf"} if field == "medical_report" else set())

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

        new_claim = Claim(
            claim_number=generate_claim_number(),
            policy_id=int(data["policy_id"]),
            incident_date=date.fromisoformat(data["incident_date"]),
            filed_date=date.fromisoformat(data["filed_date"]) if data.get("filed_date") else None,
            claim_amount=float(data["claim_amount"]),
            description=data.get("description"),
            status=data.get("status", "Submitted")
        )
        db.session.add(new_claim)
        db.session.flush()

        if required_uploads:
            claim_folder = upload_root / str(new_claim.claim_id)
            claim_folder.mkdir(parents=True, exist_ok=True)

            for field in required_uploads:
                uploaded = request.files[field]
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
            "message": "Claim created successfully",
            "claim_id": new_claim.claim_id,
            "claim_number": new_claim.claim_number
        }), 201

    except (ValueError, TypeError):
        db.session.rollback()
        for file_path in saved_paths:
            file_path.unlink(missing_ok=True)
        return jsonify({"error": "Invalid claim data or date format"}), 400
    except Exception:
        db.session.rollback()
        for file_path in saved_paths:
            file_path.unlink(missing_ok=True)
        current_app.logger.exception("Unable to create claim")
        return jsonify({"error": "Unable to create claim"}), 500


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
@role_required("Admin", "Adjuster")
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
@role_required("Admin")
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

