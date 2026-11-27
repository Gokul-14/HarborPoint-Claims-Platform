from flask import Blueprint, request, jsonify, send_from_directory
from flask_jwt_extended import get_jwt_identity
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from app import db
from app.models import Payment, Claim, User, Task, PaymentApprovalRequest
from app.auth_utils import role_required
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from pathlib import Path
from uuid import uuid4
from werkzeug.utils import secure_filename

payments_bp = Blueprint("payments", __name__)


def current_role():
    user = User.query.filter_by(
        user_id=int(get_jwt_identity())
    ).first()
    return user.role if user else None


def approved_payment_query():
    return Payment.query.join(
        Claim, Payment.claim_id == Claim.claim_id
    ).filter(func.lower(Claim.status) == "approved")


def payment_to_dict(payment):
    approval_request = PaymentApprovalRequest.query.filter_by(
        payment_id=payment.payment_id
    ).first()

    return {
        "payment_id": payment.payment_id,
        "claim_id": payment.claim_id,
        "amount": float(payment.amount),
        "payment_date": payment.payment_date.isoformat() if payment.payment_date else None,
        "payment_method": payment.payment_method,
        "payment_status": payment.payment_status,
        "upi_id": payment.upi_id,
        "transaction_reference": payment.transaction_reference,
        "bank_account_number": payment.bank_account_number,
        "bank_ifsc": payment.bank_ifsc,
        "cheque_number": payment.cheque_number,
        "cash_receipt_details": payment.cash_receipt_details,
        "payment_details": payment.payment_details,
        "verification_status": (
            approval_request.request_status
            if approval_request else "Not Required"
        ),
        "payment_request_id": (
            approval_request.request_id
            if approval_request else None
        ),
        "payment_document": (
            approval_request.original_filename
            if approval_request else None
        )
    }


@payments_bp.route("/", methods=["GET"])
@role_required("Admin", "Payment")
def get_payments():
    if current_role() == "Payment":
        payments = approved_payment_query().order_by(
            Payment.payment_id
        ).all()
    else:
        payments = Payment.query.order_by(Payment.payment_id).all()

    return jsonify([payment_to_dict(p) for p in payments]), 200


@payments_bp.route("/<int:payment_id>", methods=["GET"])
@role_required("Admin", "Payment")
def get_payment(payment_id):
    if current_role() == "Payment":
        payment = approved_payment_query().filter(
            Payment.payment_id == payment_id
        ).first()
    else:
        payment = db.session.get(Payment, payment_id)

    if not payment:
        return jsonify({"error": "Payment not found"}), 404

    return jsonify(payment_to_dict(payment)), 200


@payments_bp.route("/", methods=["POST"])
@role_required("Admin", "Payment")
def create_payment():
    data = request.get_json(silent=True)

    if not data:
        return jsonify({"error": "JSON body is required"}), 400

    required_fields = [
        "claim_id", "amount", "payment_method", "payment_status"
    ]
    missing = [field for field in required_fields if field not in data]

    if missing:
        return jsonify({
            "error": "Missing required fields",
            "missing_fields": missing
        }), 400

    try:
        claim_id = int(data["claim_id"])
        claim = db.session.get(Claim, claim_id)

        if not claim or (claim.status or "").lower() != "approved":
            return jsonify({
                "error": "Payment can only be created for an approved claim"
            }), 403

        new_payment = Payment(
            claim_id=claim_id,
            amount=float(data["amount"]),
            payment_date=date.fromisoformat(data["payment_date"]) if data.get("payment_date") else None,
            payment_method=data["payment_method"],
            payment_status=data["payment_status"]
        )
        db.session.add(new_payment)
        db.session.commit()

        return jsonify({
            "message": "Payment created successfully",
            "payment": payment_to_dict(new_payment)
        }), 201
    except (ValueError, TypeError):
        db.session.rollback()
        return jsonify({"error": "Invalid claim ID, amount or date"}), 400
    except IntegrityError:
        db.session.rollback()
        return jsonify({"error": "Invalid claim ID or database constraint"}), 409
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Unable to create payment"}), 500


@payments_bp.route("/<int:payment_id>", methods=["PUT"])
@role_required("Admin", "Payment")
def update_payment(payment_id):
    is_payment_user = current_role() == "Payment"

    if is_payment_user:
        payment = approved_payment_query().filter(
            Payment.payment_id == payment_id
        ).first()
    else:
        payment = db.session.get(Payment, payment_id)

    if not payment:
        return jsonify({"error": "Payment not found"}), 404

    data = request.get_json(silent=True)
    if not isinstance(data, dict) or not data:
        return jsonify({"error": "JSON body is required"}), 400

    detail_fields = {
        "upi_id",
        "transaction_reference",
        "bank_account_number",
        "bank_ifsc",
        "cheque_number",
        "cash_receipt_details",
        "payment_details",
    }

    if is_payment_user:
        allowed_fields = {
            "payment_date",
            "payment_method",
            "payment_status",
        } | detail_fields

        if not set(data.keys()).issubset(allowed_fields):
            return jsonify({
                "error": "Payment users can only update payment date, method, status and payment details"
            }), 403

    try:
        if "claim_id" in data:
            claim_id = int(data["claim_id"])
            claim = db.session.get(Claim, claim_id)
            if not claim or (claim.status or "").lower() != "approved":
                return jsonify({"error": "Target claim must be approved"}), 403
            payment.claim_id = claim_id

        if "amount" in data:
            payment.amount = float(data["amount"])

        if "payment_date" in data:
            payment.payment_date = (
                date.fromisoformat(data["payment_date"])
                if data["payment_date"] else None
            )

        if "payment_method" in data:
            if is_payment_user and data["payment_method"] not in ALLOWED_PAYMENT_METHODS:
                return jsonify({"error": "Invalid payment method"}), 400
            payment.payment_method = data["payment_method"]

        if "payment_status" in data:
            if is_payment_user and data["payment_status"] not in ALLOWED_PAYMENT_STATUSES:
                return jsonify({"error": "Invalid payment status"}), 400
            payment.payment_status = data["payment_status"]

        for field in detail_fields:
            if field in data:
                value = data[field]
                setattr(
                    payment,
                    field,
                    str(value).strip() if value is not None else None
                )

        # Payment users must provide method-specific details and final proof
        # before marking an approved payment as Completed.
        if is_payment_user and payment.payment_status == "Completed":
            approval_request = PaymentApprovalRequest.query.filter_by(
                payment_id=payment.payment_id
            ).first()

            if not approval_request:
                return jsonify({
                    "error": "No linked payment approval request exists"
                }), 400

            proof_folder = (
                PAYMENT_UPLOAD_ROOT
                / "proofs"
                / str(approval_request.request_id)
            )
            proof_files = list(proof_folder.glob("*__*")) if proof_folder.exists() else []

            if not proof_files:
                return jsonify({
                    "error": "Upload the final payment proof before marking this payment Completed"
                }), 400

            method = (payment.payment_method or "").strip()

            required_details = {
                "UPI": {
                    "upi_id": payment.upi_id,
                    "transaction_reference": payment.transaction_reference,
                },
                "Bank Transfer": {
                    "bank_account_number": payment.bank_account_number,
                    "bank_ifsc": payment.bank_ifsc,
                    "transaction_reference": payment.transaction_reference,
                },
                "Cheque": {
                    "cheque_number": payment.cheque_number,
                },
                "Card": {
                    "transaction_reference": payment.transaction_reference,
                    "payment_details": payment.payment_details,
                },
                "Cash": {
                    "cash_receipt_details": payment.cash_receipt_details,
                },
                "Other": {
                    "payment_details": payment.payment_details,
                },
            }

            if method not in required_details:
                return jsonify({
                    "error": "Select a supported payment method"
                }), 400

            missing = [
                field for field, value in required_details[method].items()
                if not value or not str(value).strip()
            ]

            if missing:
                return jsonify({
                    "error": "Complete the required details for " + method,
                    "missing_fields": missing,
                }), 400

        db.session.commit()
        return jsonify({
            "message": "Payment updated successfully",
            "payment": payment_to_dict(payment)
        }), 200

    except (ValueError, TypeError):
        db.session.rollback()
        return jsonify({"error": "Invalid claim ID, amount or date"}), 400
    except IntegrityError:
        db.session.rollback()
        return jsonify({"error": "Invalid claim ID or database constraint"}), 409
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Unable to update payment"}), 500


@payments_bp.route(
    "/<int:payment_id>/document",
    methods=["POST"]
)
@role_required("Admin", "Payment")
def upload_payment_document(payment_id):
    if current_role() == "Payment":
        payment = approved_payment_query().filter(
            Payment.payment_id == payment_id
        ).first()
    else:
        payment = db.session.get(Payment, payment_id)

    if not payment:
        return jsonify({"error": "Payment not found"}), 404

    approval_request = PaymentApprovalRequest.query.filter_by(
        payment_id=payment_id
    ).first()

    if not approval_request:
        return jsonify({
            "error": "No linked payment approval request exists"
        }), 404

    uploaded_file = request.files.get("payment_document")

    if not uploaded_file or not uploaded_file.filename:
        return jsonify({"error": "Select a payment proof document"}), 400

    original_filename = secure_filename(uploaded_file.filename)
    extension = Path(original_filename).suffix.lower()

    if extension not in PAYMENT_ALLOWED_EXTENSIONS:
        return jsonify({
            "error": "Only PDF, JPG, JPEG, PNG and WEBP files are allowed"
        }), 400

    file_bytes = uploaded_file.stream.read(PAYMENT_MAX_FILE_SIZE + 1)

    if not file_bytes:
        return jsonify({"error": "Uploaded document is empty"}), 400

    if len(file_bytes) > PAYMENT_MAX_FILE_SIZE:
        return jsonify({
            "error": "Payment document must not exceed 5 MB"
        }), 400

    folder = (
        PAYMENT_UPLOAD_ROOT
        / "proofs"
        / str(approval_request.request_id)
    )
    stored_filename = f"{uuid4().hex}__{original_filename}"
    new_path = folder / stored_filename

    try:
        folder.mkdir(parents=True, exist_ok=True)
        new_path.write_bytes(file_bytes)

        return jsonify({
            "message": "Payment proof uploaded successfully"
        }), 200

    except Exception:
        if new_path.exists():
            new_path.unlink()
        return jsonify({
            "error": "Unable to upload payment proof"
        }), 500


@payments_bp.route(
    "/<int:payment_id>/document",
    methods=["GET"]
)
@role_required("Admin", "Payment")
def get_payment_proof(payment_id):
    if current_role() == "Payment":
        payment = approved_payment_query().filter(
            Payment.payment_id == payment_id
        ).first()
    else:
        payment = db.session.get(Payment, payment_id)

    if not payment:
        return jsonify({"error": "Payment not found"}), 404

    approval_request = PaymentApprovalRequest.query.filter_by(
        payment_id=payment_id
    ).first()

    if not approval_request:
        return jsonify({"error": "No linked payment request exists"}), 404

    folder = (
        PAYMENT_UPLOAD_ROOT
        / "proofs"
        / str(approval_request.request_id)
    )
    proof_files = sorted(
        folder.glob("*__*"),
        key=lambda item: item.stat().st_mtime,
        reverse=True
    ) if folder.exists() else []

    if not proof_files:
        return jsonify({"error": "No payment proof uploaded"}), 404

    stored_file = proof_files[0]
    original_filename = stored_file.name.split("__", 1)[1]

    return send_from_directory(
        folder,
        stored_file.name,
        as_attachment=True,
        download_name=original_filename
    )


@payments_bp.route("/<int:payment_id>", methods=["DELETE"])
@role_required("Admin")
def delete_payment(payment_id):
    payment = db.session.get(Payment, payment_id)

    if not payment:
        return jsonify({"error": "Payment not found"}), 404

    try:
        db.session.delete(payment)
        db.session.commit()
        return jsonify({
            "message": "Payment deleted successfully",
            "payment_id": payment_id
        }), 200
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Unable to delete payment"}), 500


# ============================================================
# PAYMENT APPROVAL WORKFLOW
# ============================================================

PAYMENT_UPLOAD_ROOT = (
    Path(__file__).resolve().parents[2]
    / "uploads"
    / "payment_requests"
)

PAYMENT_ALLOWED_EXTENSIONS = {
    ".pdf", ".jpg", ".jpeg", ".png", ".webp"
}
PAYMENT_MAX_FILE_SIZE = 5 * 1024 * 1024

ALLOWED_PAYMENT_METHODS = {
    "Bank Transfer", "Cheque", "UPI", "Cash", "Card", "Other"
}

ALLOWED_PAYMENT_STATUSES = {
    "Pending", "Processing", "Completed",
    "Failed", "Cancelled"
}


def payment_request_to_dict(item):
    task = db.session.get(Task, item.task_id)
    claim = db.session.get(Claim, item.claim_id)

    return {
        "request_id": item.request_id,
        "task_id": item.task_id,
        "task_title": task.title if task else None,
        "task_status": task.status if task else None,
        "claim_id": item.claim_id,
        "claim_number": claim.claim_number if claim else None,
        "claim_status": claim.status if claim else None,
        "amount": float(item.amount),
        "payment_date": (
            item.payment_date.isoformat()
            if item.payment_date else None
        ),
        "payment_method": item.payment_method,
        "requested_payment_status": item.requested_payment_status,
        "request_status": item.request_status,
        "original_filename": item.original_filename,
        "mime_type": item.mime_type,
        "payment_id": item.payment_id,
        "created_at": (
            item.created_at.isoformat()
            if item.created_at else None
        ),
        "approved_at": (
            item.approved_at.isoformat()
            if item.approved_at else None
        )
    }


@payments_bp.route("/tasks/<int:task_id>/request", methods=["POST"])
@role_required("Admin", "Payment")
def create_payment_request(task_id):
    task = db.session.get(Task, task_id)

    if not task:
        return jsonify({"error": "Task not found"}), 404

    if (task.status or "").strip().lower() != "submitted":
        return jsonify({
            "error": "Only submitted tasks can have payment requests"
        }), 400

    existing = PaymentApprovalRequest.query.filter_by(
        task_id=task_id
    ).first()

    if existing:
        return jsonify({
            "error": "A payment request already exists for this task",
            "request": payment_request_to_dict(existing)
        }), 409

    try:
        amount = Decimal(request.form.get("amount", "").strip())

        if not amount.is_finite() or amount <= 0:
            raise ValueError("Amount must be greater than zero")

        payment_method = request.form.get(
            "payment_method", ""
        ).strip()

        if payment_method not in ALLOWED_PAYMENT_METHODS:
            return jsonify({"error": "Invalid payment method"}), 400

        payment_status = request.form.get(
            "payment_status", "Pending"
        ).strip()

        if payment_status not in ALLOWED_PAYMENT_STATUSES:
            return jsonify({"error": "Invalid payment status"}), 400

        payment_date_value = request.form.get(
            "payment_date", ""
        ).strip()

        payment_date = (
            date.fromisoformat(payment_date_value)
            if payment_date_value else None
        )

        claim = db.session.get(Claim, task.claim_id)
        if not claim:
            return jsonify({"error": "Task claim not found"}), 404

        uploaded_file = request.files.get("payment_document")
        file_bytes = None
        original_filename = None
        stored_filename = None
        mime_type = None

        if uploaded_file and uploaded_file.filename:
            original_filename = secure_filename(
                uploaded_file.filename
            )

            extension = Path(original_filename).suffix.lower()

            if extension not in PAYMENT_ALLOWED_EXTENSIONS:
                return jsonify({
                    "error": "Only PDF, JPG, JPEG, PNG and WEBP files are allowed"
                }), 400

            file_bytes = uploaded_file.stream.read(
                PAYMENT_MAX_FILE_SIZE + 1
            )

            if len(file_bytes) > PAYMENT_MAX_FILE_SIZE:
                return jsonify({
                    "error": "Payment document must not exceed 5 MB"
                }), 400

            if not file_bytes:
                return jsonify({"error": "Uploaded document is empty"}), 400

            stored_filename = f"{uuid4().hex}{extension}"
            mime_type = uploaded_file.mimetype or "application/octet-stream"

        approval_request = PaymentApprovalRequest(
            task_id=task_id,
            claim_id=task.claim_id,
            amount=amount,
            payment_date=payment_date,
            payment_method=payment_method,
            requested_payment_status=payment_status,
            request_status="Pending",
            original_filename=original_filename,
            stored_filename=stored_filename,
            mime_type=mime_type,
            requested_by=int(get_jwt_identity())
        )

        db.session.add(approval_request)
        db.session.flush()

        if file_bytes is not None:
            folder = PAYMENT_UPLOAD_ROOT / str(
                approval_request.request_id
            )
            folder.mkdir(parents=True, exist_ok=True)
            (folder / stored_filename).write_bytes(file_bytes)

        db.session.commit()

        return jsonify({
            "message": "Payment request submitted for approval",
            "request": payment_request_to_dict(approval_request)
        }), 201

    except (InvalidOperation, ValueError, TypeError):
        db.session.rollback()
        return jsonify({
            "error": "Invalid amount or payment date"
        }), 400

    except Exception:
        db.session.rollback()

        if "approval_request" in locals():
            folder = PAYMENT_UPLOAD_ROOT / str(
                approval_request.request_id
            )
            if folder.exists():
                import shutil
                shutil.rmtree(folder, ignore_errors=True)

        return jsonify({
            "error": "Unable to submit payment request"
        }), 500


@payments_bp.route("/requests", methods=["GET"])
@role_required("Admin", "Claims", "Payment")
def get_payment_requests():
    requests_list = PaymentApprovalRequest.query.order_by(
        PaymentApprovalRequest.created_at.desc()
    ).all()

    return jsonify([
        payment_request_to_dict(item)
        for item in requests_list
    ]), 200


@payments_bp.route(
    "/requests/<int:request_id>/approve",
    methods=["POST"]
)
@role_required("Admin")
def approve_payment_request(request_id):
    approval_request = db.session.get(
        PaymentApprovalRequest, request_id
    )

    if not approval_request:
        return jsonify({"error": "Payment request not found"}), 404

    if approval_request.request_status != "Pending":
        return jsonify({
            "error": "This payment request has already been processed"
        }), 409

    claim = db.session.get(Claim, approval_request.claim_id)

    if not claim:
        return jsonify({"error": "Claim not found"}), 404

    try:
        # Admin approval also approves the related claim.
        claim.status = "Approved"

        # Create the payment as Pending. The Payment user completes it
        # only after verification and payment-proof upload.
        new_payment = Payment(
            claim_id=approval_request.claim_id,
            amount=approval_request.amount,
            payment_date=approval_request.payment_date,
            payment_method=approval_request.payment_method,
            payment_status="Pending"
        )

        db.session.add(new_payment)
        db.session.flush()

        approval_request.payment_id = new_payment.payment_id
        approval_request.request_status = "Approved"
        approval_request.approved_by = int(get_jwt_identity())
        approval_request.approved_at = datetime.utcnow()

        db.session.commit()

        return jsonify({
            "message": "Payment approved and created successfully",
            "request": payment_request_to_dict(approval_request),
            "payment": payment_to_dict(new_payment)
        }), 201

    except Exception:
        db.session.rollback()
        return jsonify({
            "error": "Unable to approve payment request"
        }), 500


@payments_bp.route(
    "/requests/<int:request_id>/document",
    methods=["GET"]
)
@role_required("Admin", "Claims", "Payment")
def get_payment_request_document(request_id):
    approval_request = db.session.get(
        PaymentApprovalRequest, request_id
    )

    if not approval_request:
        return jsonify({"error": "Payment request not found"}), 404

    if not approval_request.stored_filename:
        return jsonify({"error": "No payment document was uploaded"}), 404

    folder = PAYMENT_UPLOAD_ROOT / str(request_id)

    return send_from_directory(
        folder,
        approval_request.stored_filename,
        as_attachment=True,
        download_name=approval_request.original_filename
    )


# ============================================================
# PAYMENT REQUEST DETAILS AND EDIT
# ============================================================

@payments_bp.route(
    "/requests/<int:request_id>",
    methods=["GET"]
)
@role_required("Admin", "Claims", "Payment")
def get_payment_request_details(request_id):
    approval_request = db.session.get(
        PaymentApprovalRequest, request_id
    )

    if not approval_request:
        return jsonify({"error": "Payment request not found"}), 404

    task = db.session.get(Task, approval_request.task_id)

    if not task:
        return jsonify({"error": "Related task not found"}), 404

    # Reuse the existing complete task serializer.
    from app.routes.tasks import task_to_dict

    return jsonify({
        "request": payment_request_to_dict(approval_request),
        "task": task_to_dict(task)
    }), 200


@payments_bp.route(
    "/requests/<int:request_id>",
    methods=["PUT"]
)
@role_required("Admin")
def update_payment_request(request_id):
    approval_request = db.session.get(
        PaymentApprovalRequest, request_id
    )

    if not approval_request:
        return jsonify({"error": "Payment request not found"}), 404

    if approval_request.request_status != "Pending":
        return jsonify({
            "error": "Only pending payment requests can be edited"
        }), 409

    new_file_path = None

    try:
        amount = Decimal(request.form.get("amount", "").strip())

        if not amount.is_finite() or amount <= 0:
            return jsonify({
                "error": "Amount must be greater than zero"
            }), 400

        payment_method = request.form.get(
            "payment_method", ""
        ).strip()

        if payment_method not in ALLOWED_PAYMENT_METHODS:
            return jsonify({"error": "Invalid payment method"}), 400

        payment_status = request.form.get(
            "payment_status", ""
        ).strip()

        if payment_status not in ALLOWED_PAYMENT_STATUSES:
            return jsonify({"error": "Invalid payment status"}), 400

        payment_date_value = request.form.get(
            "payment_date", ""
        ).strip()

        payment_date = (
            date.fromisoformat(payment_date_value)
            if payment_date_value else None
        )

        uploaded_file = request.files.get("payment_document")
        old_filename = approval_request.stored_filename
        old_folder = PAYMENT_UPLOAD_ROOT / str(request_id)

        new_filename = None
        original_filename = None
        mime_type = None
        file_bytes = None

        if uploaded_file and uploaded_file.filename:
            original_filename = secure_filename(
                uploaded_file.filename
            )
            extension = Path(original_filename).suffix.lower()

            if extension not in PAYMENT_ALLOWED_EXTENSIONS:
                return jsonify({
                    "error": "Only PDF, JPG, JPEG, PNG and WEBP files are allowed"
                }), 400

            file_bytes = uploaded_file.stream.read(
                PAYMENT_MAX_FILE_SIZE + 1
            )

            if len(file_bytes) > PAYMENT_MAX_FILE_SIZE:
                return jsonify({
                    "error": "Payment document must not exceed 5 MB"
                }), 400

            if not file_bytes:
                return jsonify({
                    "error": "Uploaded document is empty"
                }), 400

            new_filename = f"{uuid4().hex}{extension}"
            mime_type = uploaded_file.mimetype or "application/octet-stream"

        approval_request.amount = amount
        approval_request.payment_date = payment_date
        approval_request.payment_method = payment_method
        approval_request.requested_payment_status = payment_status

        if file_bytes is not None:
            old_folder.mkdir(parents=True, exist_ok=True)
            new_file_path = old_folder / new_filename
            new_file_path.write_bytes(file_bytes)

            approval_request.original_filename = original_filename
            approval_request.stored_filename = new_filename
            approval_request.mime_type = mime_type

        db.session.commit()

        # Remove the previous document only after a successful commit.
        if file_bytes is not None and old_filename:
            old_file_path = old_folder / old_filename
            if old_file_path.exists():
                old_file_path.unlink()

        return jsonify({
            "message": "Payment request updated successfully",
            "request": payment_request_to_dict(approval_request)
        }), 200

    except (InvalidOperation, ValueError, TypeError):
        db.session.rollback()

        if new_file_path and new_file_path.exists():
            new_file_path.unlink()

        return jsonify({
            "error": "Invalid amount or payment date"
        }), 400

    except Exception:
        db.session.rollback()

        if new_file_path and new_file_path.exists():
            new_file_path.unlink()

        return jsonify({
            "error": "Unable to update payment request"
        }), 500
