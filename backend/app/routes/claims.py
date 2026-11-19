
from flask import Blueprint, request, jsonify
from app import db
from app.models import Claim
from app.auth_utils import role_required
from datetime import date

claims_bp = Blueprint("claims", __name__)


# GET: Display all claims
@claims_bp.route("/", methods=["GET"])
@role_required("Admin", "Manager", "Adjuster")
def get_claims():
    claims = Claim.query.order_by(Claim.claim_id).all()

    result = []

    for claim in claims:
        result.append({
            "claim_id": claim.claim_id,
            "claim_number": claim.claim_number,
            "policy_id": claim.policy_id,
            "incident_date": claim.incident_date.isoformat() if claim.incident_date else None,
            "filed_date": claim.filed_date.isoformat() if claim.filed_date else None,
            "claim_amount": float(claim.claim_amount),
            "description": claim.description,
            "status": claim.status
        })

    return jsonify(result), 200


# GET: Display one claim by ID
@claims_bp.route("/<int:claim_id>", methods=["GET"])
@role_required("Admin", "Manager", "Adjuster")
def get_claim(claim_id):
    claim = db.session.get(Claim, claim_id)

    if not claim:
        return jsonify({"error": "Claim not found"}), 404

    return jsonify({
        "claim_id": claim.claim_id,
        "claim_number": claim.claim_number,
        "policy_id": claim.policy_id,
        "claim_amount": float(claim.claim_amount),
        "status": claim.status
    }), 200


# POST: Create a new claim
@claims_bp.route("/", methods=["POST"])
@role_required("Admin", "Manager")
def create_claim():
    data = request.get_json()

    if not data:
        return jsonify({"error": "JSON data is required"}), 400

    required_fields = [
        "claim_number",
        "policy_id",
        "incident_date",
        "claim_amount"
    ]

    for field in required_fields:
        if field not in data:
            return jsonify({"error": f"{field} is required"}), 400

    try:
        new_claim = Claim(
            claim_number=data["claim_number"],
            policy_id=int(data["policy_id"]),
            incident_date=date.fromisoformat(data["incident_date"]),
            filed_date=date.fromisoformat(data["filed_date"]) if data.get("filed_date") else None,
            claim_amount=float(data["claim_amount"]),
            description=data.get("description"),
            status=data.get("status", "Submitted")
        )

        db.session.add(new_claim)
        db.session.commit()

        return jsonify({
            "message": "Claim created successfully",
            "claim_id": new_claim.claim_id,
            "claim_number": new_claim.claim_number
        }), 201

    except (ValueError, TypeError):
        db.session.rollback()
        return jsonify({"error": "Invalid claim data or date format"}), 400

    except Exception:
        db.session.rollback()
        return jsonify({"error": "Unable to create claim. Check the submitted data."}), 500


# PUT: Update an existing claim
@claims_bp.route("/<int:claim_id>", methods=["PUT"])
@role_required("Admin", "Manager")
def update_claim(claim_id):
    claim = db.session.get(Claim, claim_id)

    if not claim:
        return jsonify({"error": "Claim not found"}), 404

    data = request.get_json()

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
            claim.filed_date = (
                date.fromisoformat(data["filed_date"])
                if data["filed_date"] else None
            )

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


# DELETE: Safely delete a claim
@claims_bp.route("/<int:claim_id>", methods=["DELETE"])
@role_required("Admin")
def delete_claim(claim_id):
    claim = db.session.get(Claim, claim_id)

    if not claim:
        return jsonify({
            "error": "Claim not found"
        }), 404

    try:
        # Check related tasks
        task_count = db.session.execute(
            db.text("SELECT COUNT(*) FROM tasks WHERE claim_id = :id"),
            {"id": claim_id}
        ).scalar()

        # Check related payments
        payment_count = db.session.execute(
            db.text("SELECT COUNT(*) FROM payments WHERE claim_id = :id"),
            {"id": claim_id}
        ).scalar()

        # Protect related records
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
        return jsonify({
            "error": "Unable to delete claim"
        }), 500
