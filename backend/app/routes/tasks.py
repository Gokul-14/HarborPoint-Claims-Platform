
from flask import Blueprint, request, jsonify
from app import db
from app.models import Task
from app.auth_utils import role_required
from datetime import date
from sqlalchemy.exc import IntegrityError

tasks_bp = Blueprint("tasks", __name__)


def task_to_dict(task):
    return {
        "task_id": task.task_id,
        "claim_id": task.claim_id,
        "adjuster_id": task.adjuster_id,
        "title": task.title,
        "description": task.description,
        "due_date": task.due_date.isoformat() if task.due_date else None,
        "priority": task.priority,
        "status": task.status
    }


# GET all tasks
@tasks_bp.route("/", methods=["GET"])
@role_required("Admin", "Manager", "Adjuster")
def get_tasks():
    tasks = Task.query.order_by(Task.task_id).all()
    return jsonify([task_to_dict(task) for task in tasks]), 200


# GET task by ID
@tasks_bp.route("/<int:task_id>", methods=["GET"])
@role_required("Admin", "Manager", "Adjuster")
def get_task(task_id):
    task = db.session.get(Task, task_id)

    if not task:
        return jsonify({"error": "Task not found"}), 404

    return jsonify(task_to_dict(task)), 200


# POST: Create task
@tasks_bp.route("/", methods=["POST"])
@role_required("Admin", "Manager")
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

    except Exception as error:
        db.session.rollback()
        return jsonify({"error": str(error)}), 500


# PUT: Update task
@tasks_bp.route("/<int:task_id>", methods=["PUT"])
@role_required("Admin", "Manager")
def update_task(task_id):
    task = db.session.get(Task, task_id)

    if not task:
        return jsonify({"error": "Task not found"}), 404

    data = request.get_json(silent=True)

    if not data:
        return jsonify({"error": "JSON body is required"}), 400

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

    except Exception as error:
        db.session.rollback()
        return jsonify({"error": str(error)}), 500


# DELETE: Delete task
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

    except Exception as error:
        db.session.rollback()
        return jsonify({"error": str(error)}), 500
