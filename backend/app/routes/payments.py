
from flask import Blueprint, request, jsonify
from app import db
from app.models import Payment
from app.auth_utils import role_required
from datetime import date
from sqlalchemy.exc import IntegrityError

payments_bp = Blueprint("payments", __name__)


def payment_to_dict(payment):
    return {
        "payment_id": payment.payment_id,
        "claim_id": payment.claim_id,
        "amount": float(payment.amount),
        "payment_date": (
            payment.payment_date.isoformat()
            if payment.payment_date else None
        ),
        "payment_method": payment.payment_method,
        "payment_status": payment.payment_status
    }


# GET all payments
@payments_bp.route("/", methods=["GET"])
@role_required("Admin", "Manager", "Adjuster")
def get_payments():
    payments = Payment.query.order_by(Payment.payment_id).all()
    return jsonify([payment_to_dict(p) for p in payments]), 200


# GET payment by ID
@payments_bp.route("/<int:payment_id>", methods=["GET"])
@role_required("Admin", "Manager", "Adjuster")
def get_payment(payment_id):
    payment = db.session.get(Payment, payment_id)

    if not payment:
        return jsonify({"error": "Payment not found"}), 404

    return jsonify(payment_to_dict(payment)), 200


# POST create payment
@payments_bp.route("/", methods=["POST"])
@role_required("Admin", "Manager")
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
        payment_date = data.get("payment_date")

        new_payment = Payment(
            claim_id=int(data["claim_id"]),
            amount=float(data["amount"]),
            payment_date=(
                date.fromisoformat(payment_date)
                if payment_date else None
            ),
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
        return jsonify({
            "error": "Invalid claim ID or database constraint"
        }), 409

    except Exception as error:
        db.session.rollback()
        return jsonify({"error": str(error)}), 500


# PUT update payment
@payments_bp.route("/<int:payment_id>", methods=["PUT"])
@role_required("Admin", "Manager")
def update_payment(payment_id):
    payment = db.session.get(Payment, payment_id)

    if not payment:
        return jsonify({"error": "Payment not found"}), 404

    data = request.get_json(silent=True)

    if not data:
        return jsonify({"error": "JSON body is required"}), 400

    try:
        if "claim_id" in data:
            payment.claim_id = int(data["claim_id"])

        if "amount" in data:
            payment.amount = float(data["amount"])

        if "payment_date" in data:
            payment.payment_date = (
                date.fromisoformat(data["payment_date"])
                if data["payment_date"] else None
            )

        if "payment_method" in data:
            payment.payment_method = data["payment_method"]

        if "payment_status" in data:
            payment.payment_status = data["payment_status"]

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
        return jsonify({
            "error": "Invalid claim ID or database constraint"
        }), 409

    except Exception as error:
        db.session.rollback()
        return jsonify({"error": str(error)}), 500


# DELETE payment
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

    except Exception as error:
        db.session.rollback()
        return jsonify({"error": str(error)}), 500
