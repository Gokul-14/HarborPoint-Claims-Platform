
from flask import Blueprint, request, jsonify
from app import db
from app.models import Policy
from app.auth_utils import role_required
from datetime import date
from sqlalchemy.exc import IntegrityError

policies_bp = Blueprint("policies", __name__)


def policy_to_dict(policy):
    return {
        "policy_id": policy.policy_id,
        "policy_number": policy.policy_number,
        "customer_name": policy.customer_name,
        "policy_type": policy.policy_type,
        "coverage_amount": float(policy.coverage_amount),
        "start_date": policy.start_date.isoformat() if policy.start_date else None,
        "end_date": policy.end_date.isoformat() if policy.end_date else None,
        "status": policy.status
    }


# GET all policies
@policies_bp.route("/", methods=["GET"])
@role_required("Admin", "Manager", "Adjuster")
def get_policies():
    policies = Policy.query.order_by(Policy.policy_id).all()
    return jsonify([policy_to_dict(p) for p in policies]), 200


# GET one policy
@policies_bp.route("/<int:policy_id>", methods=["GET"])
@role_required("Admin", "Manager", "Adjuster")
def get_policy(policy_id):
    policy = db.session.get(Policy, policy_id)

    if not policy:
        return jsonify({"error": "Policy not found"}), 404

    return jsonify(policy_to_dict(policy)), 200


# POST: Create a new policy
@policies_bp.route("/", methods=["POST"])
@role_required("Admin", "Manager")
def create_policy():
    data = request.get_json(silent=True)

    if not data:
        return jsonify({"error": "JSON body is required"}), 400

    required_fields = [
        "policy_number",
        "customer_name",
        "policy_type",
        "coverage_amount",
        "start_date",
        "end_date",
        "status"
    ]

    missing = [field for field in required_fields if field not in data]

    if missing:
        return jsonify({
            "error": "Missing required fields",
            "missing_fields": missing
        }), 400

    try:
        new_policy = Policy(
            policy_number=data["policy_number"],
            customer_name=data["customer_name"],
            policy_type=data["policy_type"],
            coverage_amount=float(data["coverage_amount"]),
            start_date=date.fromisoformat(data["start_date"]),
            end_date=date.fromisoformat(data["end_date"]),
            status=data["status"]
        )

        db.session.add(new_policy)
        db.session.commit()

        return jsonify({
            "message": "Policy created successfully",
            "policy": policy_to_dict(new_policy)
        }), 201

    except (ValueError, TypeError):
        db.session.rollback()
        return jsonify({
            "error": "Invalid coverage amount or date format"
        }), 400

    except IntegrityError:
        db.session.rollback()
        return jsonify({
            "error": "Policy number already exists or database constraint failed"
        }), 409

    except Exception as error:
        db.session.rollback()
        return jsonify({"error": str(error)}), 500


# PUT: Update an existing policy
@policies_bp.route("/<int:policy_id>", methods=["PUT"])
@role_required("Admin", "Manager")
def update_policy(policy_id):
    policy = db.session.get(Policy, policy_id)

    if not policy:
        return jsonify({"error": "Policy not found"}), 404

    data = request.get_json(silent=True)

    if not data:
        return jsonify({"error": "JSON body is required"}), 400

    try:
        if "policy_number" in data:
            policy.policy_number = data["policy_number"]

        if "customer_name" in data:
            policy.customer_name = data["customer_name"]

        if "policy_type" in data:
            policy.policy_type = data["policy_type"]

        if "coverage_amount" in data:
            policy.coverage_amount = float(data["coverage_amount"])

        if "start_date" in data:
            policy.start_date = date.fromisoformat(data["start_date"])

        if "end_date" in data:
            policy.end_date = date.fromisoformat(data["end_date"])

        if "status" in data:
            policy.status = data["status"]

        db.session.commit()

        return jsonify({
            "message": "Policy updated successfully",
            "policy": policy_to_dict(policy)
        }), 200

    except (ValueError, TypeError):
        db.session.rollback()
        return jsonify({"error": "Invalid amount or date format"}), 400

    except IntegrityError:
        db.session.rollback()
        return jsonify({"error": "Policy number already exists"}), 409

    except Exception as error:
        db.session.rollback()
        return jsonify({"error": str(error)}), 500


# DELETE: Delete a policy safely
@policies_bp.route("/<int:policy_id>", methods=["DELETE"])
@role_required("Admin")
def delete_policy(policy_id):
    policy = db.session.get(Policy, policy_id)

    if not policy:
        return jsonify({"error": "Policy not found"}), 404

    try:
        related_claims = db.session.execute(
            db.text(
                "SELECT COUNT(*) FROM claims WHERE policy_id = :policy_id"
            ),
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

    except Exception as error:
        db.session.rollback()
        return jsonify({"error": str(error)}), 500
