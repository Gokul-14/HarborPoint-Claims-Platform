
from flask import Blueprint, request, jsonify
from app import db
from app.models import Adjuster
from app.auth_utils import role_required
from sqlalchemy.exc import IntegrityError

adjusters_bp = Blueprint("adjusters", __name__)


def adjuster_to_dict(adjuster):
    return {
        "adjuster_id": adjuster.adjuster_id,
        "full_name": adjuster.full_name,
        "email": adjuster.email,
        "phone": adjuster.phone,
        "department": adjuster.department,
        "active": adjuster.active
    }


# GET all adjusters
@adjusters_bp.route("/", methods=["GET"])
@role_required("Admin", "Manager", "Adjuster")
def get_adjusters():
    adjusters = Adjuster.query.order_by(Adjuster.adjuster_id).all()
    return jsonify([adjuster_to_dict(a) for a in adjusters]), 200


# GET adjuster by ID
@adjusters_bp.route("/<int:adjuster_id>", methods=["GET"])
@role_required("Admin", "Manager", "Adjuster")
def get_adjuster(adjuster_id):
    adjuster = db.session.get(Adjuster, adjuster_id)

    if not adjuster:
        return jsonify({"error": "Adjuster not found"}), 404

    return jsonify(adjuster_to_dict(adjuster)), 200


# POST: Create adjuster
@adjusters_bp.route("/", methods=["POST"])
@role_required("Admin", "Manager")
def create_adjuster():
    data = request.get_json(silent=True)

    if not data:
        return jsonify({"error": "JSON body is required"}), 400

    required_fields = ["full_name", "email", "phone", "department", "active"]
    missing = [field for field in required_fields if field not in data]

    if missing:
        return jsonify({
            "error": "Missing required fields",
            "missing_fields": missing
        }), 400

    try:
        new_adjuster = Adjuster(
            full_name=data["full_name"],
            email=data["email"],
            phone=data["phone"],
            department=data["department"],
            active=data["active"]
        )

        db.session.add(new_adjuster)
        db.session.commit()

        return jsonify({
            "message": "Adjuster created successfully",
            "adjuster": adjuster_to_dict(new_adjuster)
        }), 201

    except IntegrityError:
        db.session.rollback()
        return jsonify({
            "error": "Email already exists or database constraint failed"
        }), 409

    except Exception as error:
        db.session.rollback()
        return jsonify({"error": str(error)}), 500


# PUT: Update adjuster
@adjusters_bp.route("/<int:adjuster_id>", methods=["PUT"])
@role_required("Admin", "Manager")
def update_adjuster(adjuster_id):
    adjuster = db.session.get(Adjuster, adjuster_id)

    if not adjuster:
        return jsonify({"error": "Adjuster not found"}), 404

    data = request.get_json(silent=True)

    if not data:
        return jsonify({"error": "JSON body is required"}), 400

    try:
        allowed_fields = [
            "full_name",
            "email",
            "phone",
            "department",
            "active"
        ]

        for field in allowed_fields:
            if field in data:
                setattr(adjuster, field, data[field])

        db.session.commit()

        return jsonify({
            "message": "Adjuster updated successfully",
            "adjuster": adjuster_to_dict(adjuster)
        }), 200

    except IntegrityError:
        db.session.rollback()
        return jsonify({
            "error": "Email already exists or database constraint failed"
        }), 409

    except Exception as error:
        db.session.rollback()
        return jsonify({"error": str(error)}), 500


# DELETE adjuster safely
@adjusters_bp.route("/<int:adjuster_id>", methods=["DELETE"])
@role_required("Admin")
def delete_adjuster(adjuster_id):
    adjuster = db.session.get(Adjuster, adjuster_id)

    if not adjuster:
        return jsonify({"error": "Adjuster not found"}), 404

    try:
        related_tasks = db.session.execute(
            db.text(
                "SELECT COUNT(*) FROM tasks WHERE adjuster_id = :adjuster_id"
            ),
            {"adjuster_id": adjuster_id}
        ).scalar()

        if related_tasks > 0:
            return jsonify({
                "error": "Adjuster cannot be deleted",
                "reason": "Tasks are assigned to this adjuster",
                "related_tasks": related_tasks
            }), 409

        db.session.delete(adjuster)
        db.session.commit()

        return jsonify({
            "message": "Adjuster deleted successfully",
            "adjuster_id": adjuster_id
        }), 200

    except Exception as error:
        db.session.rollback()
        return jsonify({"error": str(error)}), 500
