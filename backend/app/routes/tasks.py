from flask import Blueprint, request, jsonify, send_from_directory
from flask_jwt_extended import get_jwt_identity
from app import db
from app.models import Task, Adjuster, Claim, Policy, Customer, ClaimAttachment
from app.auth_utils import role_required
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from pathlib import Path
from uuid import uuid4
from werkzeug.utils import secure_filename
from sqlalchemy.exc import IntegrityError

tasks_bp = Blueprint("tasks", __name__)

UPLOAD_ROOT = Path(__file__).resolve().parents[2] / "uploads" / "tasks"
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".doc", ".docx", ".pdf"}
MAX_IMAGE_SIZE = 5 * 1024 * 1024


def get_current_role():
    from app.models import User
    user = db.session.get(User, int(get_jwt_identity()))
    return user.role if user else None


def assigned_task_query(user_id):
    return Task.query.join(
        Adjuster, Task.adjuster_id == Adjuster.adjuster_id
    ).filter(Adjuster.user_id == user_id)


def task_to_dict(task):
    claim = db.session.get(Claim, task.claim_id)
    policy = db.session.get(Policy, claim.policy_id) if claim else None
    customer = (
        db.session.get(Customer, policy.customer_id)
        if policy and policy.customer_id else None
    )
    adjuster = db.session.get(Adjuster, task.adjuster_id) if task.adjuster_id else None

    return {
        "task_id": task.task_id,
        "claim_id": task.claim_id,
        "claim_number": claim.claim_number if claim else None,
        "claim": {
            "claim_id": claim.claim_id,
            "claim_number": claim.claim_number,
            "policy_id": claim.policy_id,
            "incident_date": claim.incident_date.isoformat() if claim.incident_date else None,
            "filed_date": claim.filed_date.isoformat() if claim.filed_date else None,
            "claim_amount": str(claim.claim_amount) if claim.claim_amount is not None else None,
            "description": claim.description,
            "status": claim.status,
            "attachments": [
                {
                    "attachment_id": item.attachment_id,
                    "attachment_type": item.attachment_type,
                    "original_filename": item.original_filename,
                    "mime_type": item.mime_type,
                }
                for item in ClaimAttachment.query.filter_by(
                    claim_id=claim.claim_id
                ).order_by(ClaimAttachment.attachment_id).all()
            ] if claim else [],
        } if claim else None,
        "policy": {
            "policy_id": policy.policy_id,
            "policy_number": policy.policy_number,
            "policy_name": policy.policy_name,
            "policy_type": policy.policy_type,
            "policy_details": policy.policy_details,
            "coverage_amount": str(policy.coverage_amount) if policy.coverage_amount is not None else None,
            "start_date": policy.start_date.isoformat() if policy.start_date else None,
            "end_date": policy.end_date.isoformat() if policy.end_date else None,
            "status": policy.status,
        } if policy else None,
        "customer": {
            "customer_id": customer.customer_id,
            "customer_code": customer.customer_code,
            "customer_name": customer.customer_name,
            "email": customer.email,
            "phone": customer.phone,
            "address": customer.address,
        } if customer else {
            "customer_name": policy.customer_name if policy else None
        },
        "customer_name": customer.customer_name if customer else (
            policy.customer_name if policy else None
        ),
        "adjuster_id": task.adjuster_id,
        "adjuster": {
            "full_name": adjuster.full_name,
            "email": adjuster.email,
            "phone": adjuster.phone,
            "department": adjuster.department,
        } if adjuster else None,
        "title": task.title,
        "description": task.description,
        "due_date": task.due_date.isoformat() if task.due_date else None,
        "priority": task.priority,
        "status": task.status,
        "recommended_amount": (
            str(task.recommended_amount)
            if task.recommended_amount is not None else None
        ),
        "adjuster_photo_url": (
            f"/api/tasks/{task.task_id}/uploads/adjuster"
            if task.adjuster_photo else None
        ),
        "vehicle_inspection_photo_url": (
            f"/api/tasks/{task.task_id}/uploads/vehicle"
            if task.vehicle_inspection_photo else None
        ),
        "submitted_at": task.submitted_at.isoformat() if task.submitted_at else None,
        "rejected_at": task.rejected_at.isoformat() if task.rejected_at else None,
    }


def get_accessible_task(task_id):
    role = get_current_role()

    if role == "Adjuster":
        return assigned_task_query(int(get_jwt_identity())).filter(
            Task.task_id == task_id
        ).first()

    if role == "Payment":
        return Task.query.filter(
            Task.task_id == task_id,
            Task.status.ilike("submitted")
        ).first()

    return db.session.get(Task, task_id)


@tasks_bp.route("/", methods=["GET"])
@role_required("Admin", "Adjuster", "Payment")
def get_tasks():
    role = get_current_role()

    if role == "Adjuster":
        tasks = assigned_task_query(int(get_jwt_identity())).order_by(
            Task.task_id
        ).all()
    elif role == "Payment":
        tasks = Task.query.filter(
            Task.status.ilike("submitted")
        ).order_by(Task.task_id).all()
    else:
        tasks = Task.query.order_by(Task.task_id).all()

    return jsonify([task_to_dict(task) for task in tasks]), 200


@tasks_bp.route("/<int:task_id>", methods=["GET"])
@role_required("Admin", "Adjuster", "Payment")
def get_task(task_id):
    task = get_accessible_task(task_id)

    if not task:
        return jsonify({"error": "Task not found"}), 404

    return jsonify(task_to_dict(task)), 200


@tasks_bp.route("/<int:task_id>/uploads/<image_type>", methods=["GET"])
@role_required("Admin", "Adjuster", "Payment")
def get_task_upload(task_id, image_type):
    task = get_accessible_task(task_id)

    if not task:
        return jsonify({"error": "Task not found"}), 404

    filenames = {
        "adjuster": task.adjuster_photo,
        "vehicle": task.vehicle_inspection_photo,
    }
    filename = filenames.get(image_type)

    if not filename:
        return jsonify({"error": "Image not found"}), 404

    folder = UPLOAD_ROOT / str(task_id)
    return send_from_directory(folder, filename, as_attachment=False)


@tasks_bp.route("/", methods=["POST"])
@role_required("Admin")
def create_task():
    data = request.get_json(silent=True)

    if not data:
        return jsonify({"error": "JSON body is required"}), 400

    required_fields = [
        "claim_id", "adjuster_id", "title",
        "description", "due_date", "priority", "status"
    ]
    missing = [field for field in required_fields if field not in data]

    if missing:
        return jsonify({
            "error": "Missing required fields",
            "missing_fields": missing
        }), 400

    try:
        new_task = Task(
            claim_id=int(data["claim_id"]),
            adjuster_id=int(data["adjuster_id"]),
            title=data["title"],
            description=data["description"],
            due_date=date.fromisoformat(data["due_date"]),
            priority=data["priority"],
            status=data["status"]
        )
        db.session.add(new_task)
        db.session.commit()

        return jsonify({
            "message": "Task created successfully",
            "task": task_to_dict(new_task)
        }), 201

    except (ValueError, TypeError):
        db.session.rollback()
        return jsonify({"error": "Invalid ID or date format"}), 400
    except IntegrityError:
        db.session.rollback()
        return jsonify({
            "error": "Invalid claim ID, adjuster ID or database constraint"
        }), 409
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Unable to create task"}), 500


@tasks_bp.route("/<int:task_id>/reject", methods=["POST"])
@role_required("Adjuster")
def reject_task(task_id):
    task = assigned_task_query(int(get_jwt_identity())).filter(
        Task.task_id == task_id
    ).first()

    if not task:
        return jsonify({"error": "Task not found"}), 404

    if (task.status or "").strip().lower() not in (
        "assigned", "pending", "in progress"
    ):
        return jsonify({
            "error": "Only Assigned, Pending or In Progress tasks can be rejected"
        }), 409

    task.status = "Rejected"
    task.rejected_at = datetime.utcnow()

    try:
        db.session.commit()
        return jsonify({
            "message": "Task rejected successfully",
            "task": task_to_dict(task)
        }), 200
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Unable to reject task"}), 500


@tasks_bp.route("/<int:task_id>/submit", methods=["POST"])
@role_required("Adjuster")
def submit_task(task_id):
    task = assigned_task_query(int(get_jwt_identity())).filter(
        Task.task_id == task_id
    ).first()

    if not task:
        return jsonify({"error": "Task not found"}), 404

    if (task.status or "").strip().lower() not in ("assigned", "pending", "in progress"):
        return jsonify({
            "error": "Only Pending or In Progress tasks can be submitted"
        }), 409

    amount_text = request.form.get("recommended_amount", "").strip()

    try:
        amount = Decimal(amount_text)
        if not amount.is_finite() or amount <= 0:
            raise InvalidOperation
    except (InvalidOperation, ValueError):
        return jsonify({"error": "Enter a valid positive recommended amount"}), 400

    uploads = {
        "adjuster": request.files.get("adjuster_photo"),
        "vehicle": request.files.get("vehicle_inspection_photo"),
    }

    if any(file is None or not file.filename for file in uploads.values()):
        return jsonify({
            "error": "Both Adjuster photo and vehicle inspection photo are required"
        }), 400

    prepared = {}
    for image_type, file in uploads.items():
        safe_name = secure_filename(file.filename)
        extension = Path(safe_name).suffix.lower()

        if extension not in ALLOWED_EXTENSIONS:
            return jsonify({
                "error": f"Unsupported file format. Use JPG, JPEG, PNG, WEBP, DOC, DOCX or PDF."
            }), 400

        allowed_mime_types = {
            ".jpg": {"image/jpeg"},
            ".jpeg": {"image/jpeg"},
            ".png": {"image/png"},
            ".webp": {"image/webp"},
            ".doc": {"application/msword", "application/octet-stream"},
            ".docx": {
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                "application/octet-stream",
            },
            ".pdf": {"application/pdf", "application/octet-stream"},
        }
        if file.mimetype not in allowed_mime_types.get(extension, set()):
            return jsonify({"error": f"Invalid file type for {image_type}"}), 400

        file.stream.seek(0, 2)
        size = file.stream.tell()
        file.stream.seek(0)

        if size <= 0 or size > MAX_IMAGE_SIZE:
            return jsonify({
                "error": "Each file must be greater than 0 bytes and no larger than 5 MB"
            }), 400

        prepared[image_type] = file

    folder = UPLOAD_ROOT / str(task_id)
    folder.mkdir(parents=True, exist_ok=True)

    stored = {}
    try:
        for image_type, file in prepared.items():
            extension = Path(secure_filename(file.filename)).suffix.lower()
            filename = f"{image_type}_{uuid4().hex}{extension}"
            file.save(folder / filename)
            stored[image_type] = filename

        task.recommended_amount = amount
        task.adjuster_photo = stored["adjuster"]
        task.vehicle_inspection_photo = stored["vehicle"]
        task.submitted_at = datetime.utcnow()
        task.status = "Submitted"

        db.session.commit()

        return jsonify({
            "message": "Task submitted successfully. Awaiting Admin review.",
            "task": task_to_dict(task)
        }), 200

    except Exception:
        db.session.rollback()
        for filename in stored.values():
            try:
                (folder / filename).unlink(missing_ok=True)
            except OSError:
                pass
        return jsonify({"error": "Unable to submit task"}), 500


@tasks_bp.route("/<int:task_id>", methods=["PUT"])
@role_required("Admin")
def update_task(task_id):
    data = request.get_json(silent=True)

    if not data:
        return jsonify({"error": "JSON body is required"}), 400

    task = db.session.get(Task, task_id)

    if not task:
        return jsonify({"error": "Task not found"}), 404

    try:
        if "claim_id" in data:
            task.claim_id = int(data["claim_id"])
        if "adjuster_id" in data:
            task.adjuster_id = int(data["adjuster_id"])
        if "title" in data:
            task.title = data["title"]
        if "description" in data:
            task.description = data["description"]
        if "due_date" in data:
            task.due_date = date.fromisoformat(data["due_date"])
        if "priority" in data:
            task.priority = data["priority"]
        if "status" in data:
            task.status = data["status"]

        db.session.commit()
        return jsonify({
            "message": "Task updated successfully",
            "task": task_to_dict(task)
        }), 200

    except (ValueError, TypeError):
        db.session.rollback()
        return jsonify({"error": "Invalid ID or date format"}), 400
    except IntegrityError:
        db.session.rollback()
        return jsonify({"error": "Invalid claim ID or adjuster ID"}), 409
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Unable to update task"}), 500


@tasks_bp.route("/<int:task_id>", methods=["DELETE"])
@role_required("Admin")
def delete_task(task_id):
    task = db.session.get(Task, task_id)

    if not task:
        return jsonify({"error": "Task not found"}), 404

    try:
        db.session.delete(task)
        db.session.commit()
        return jsonify({
            "message": "Task deleted successfully",
            "task_id": task_id
        }), 200
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Unable to delete task"}), 500
