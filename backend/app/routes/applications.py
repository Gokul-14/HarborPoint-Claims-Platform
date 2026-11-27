from datetime import datetime
import secrets

from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt, get_jwt_identity

from app import db
from app.models import (
    User,
    Customer,
    OnlineInsuranceApplication
)

applications_bp = Blueprint("applications", __name__)

ALLOWED_TYPES = {
    "Health Insurance",
    "Vehicle Insurance",
    "Life Insurance",
    "Home Insurance",
    "Travel Insurance"
}

ALLOWED_STATUSES = {
    "Under Review",
    "Approved",
    "Rejected"
}


def serialize_application(application):
    client = db.session.get(User, application.user_id)
    customer = db.session.get(Customer, application.customer_id)
    reviewer = (
        db.session.get(User, application.reviewed_by)
        if application.reviewed_by else None
    )

    return {
        "application_id": application.application_id,
        "application_number": application.application_number,
        "user_id": application.user_id,
        "username": client.username if client else None,
        "customer_id": application.customer_id,
        "customer_code": customer.customer_code if customer else None,
        "insurance_type": application.insurance_type,
        "applicant_name": application.applicant_name,
        "applicant_email": application.applicant_email,
        "applicant_phone": application.applicant_phone,
        "application_data": application.application_data or {},
        "status": application.status,
        "admin_remarks": application.admin_remarks,
        "reviewed_by": application.reviewed_by,
        "reviewer_name": reviewer.username if reviewer else None,
        "reviewed_at": (
            application.reviewed_at.isoformat()
            if application.reviewed_at else None
        ),
        "created_at": (
            application.created_at.isoformat()
            if application.created_at else None
        ),
        "updated_at": (
            application.updated_at.isoformat()
            if application.updated_at else None
        )
    }


def get_active_client():
    if get_jwt().get("role") != "Client":
        return None, (jsonify({"error": "Client access only"}), 403)

    try:
        user_id = int(get_jwt_identity())
    except (TypeError, ValueError):
        return None, (jsonify({"error": "Invalid user identity"}), 401)

    client = db.session.get(User, user_id)

    if not client or client.role != "Client" or not client.is_active:
        return None, (jsonify({"error": "Active client account not found"}), 404)

    if not client.customer_id:
        return None, (
            jsonify({"error": "Your account is not linked to a customer record"}),
            403
        )

    customer = db.session.get(Customer, client.customer_id)

    if not customer:
        return None, (jsonify({"error": "Customer record not found"}), 404)

    return (client, customer), None


# CLIENT: SUBMIT A NEW INSURANCE APPLICATION
@applications_bp.route("/", methods=["POST"])
@jwt_required()
def submit_application():
    result, error = get_active_client()
    if error:
        return error

    client, customer = result
    data = request.get_json(silent=True) or {}

    insurance_type = (data.get("insurance_type") or "").strip()
    applicant_name = (data.get("applicant_name") or "").strip()
    applicant_email = (data.get("applicant_email") or "").strip().lower()
    applicant_phone = (data.get("applicant_phone") or "").strip()
    application_data = data.get("application_data", {})

    if insurance_type not in ALLOWED_TYPES:
        return jsonify({"error": "Select a valid insurance type"}), 400

    if not applicant_name or not applicant_email or not applicant_phone:
        return jsonify({
            "error": "Applicant name, email and phone are required"
        }), 400

    if not isinstance(application_data, dict):
        return jsonify({"error": "Application details must be an object"}), 400

    if len(applicant_name) > 120 or len(applicant_email) > 150:
        return jsonify({"error": "Applicant information is too long"}), 400

    if len(applicant_phone) > 30:
        return jsonify({"error": "Phone number is too long"}), 400

    application = OnlineInsuranceApplication(
        application_number=(
            f"HPA-{datetime.now().strftime('%Y%m%d')}-"
            f"{secrets.token_hex(4).upper()}"
        ),
        user_id=client.user_id,
        customer_id=customer.customer_id,
        insurance_type=insurance_type,
        applicant_name=applicant_name,
        applicant_email=applicant_email,
        applicant_phone=applicant_phone,
        application_data=application_data,
        status="Pending"
    )

    try:
        db.session.add(application)
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Unable to submit application"}), 500

    return jsonify({
        "message": "Insurance application submitted successfully",
        "application": serialize_application(application)
    }), 201


# CLIENT: VIEW ONLY THEIR OWN APPLICATIONS
@applications_bp.route("/mine", methods=["GET"])
@jwt_required()
def get_my_applications():
    result, error = get_active_client()
    if error:
        return error

    client, customer = result

    applications = OnlineInsuranceApplication.query.filter_by(
        user_id=client.user_id,
        customer_id=customer.customer_id
    ).order_by(
        OnlineInsuranceApplication.created_at.desc()
    ).all()

    return jsonify({
        "total": len(applications),
        "applications": [
            serialize_application(application)
            for application in applications
        ]
    }), 200


# ADMIN: VIEW ALL ONLINE APPLICATIONS
@applications_bp.route("/", methods=["GET"])
@jwt_required()
def get_all_applications():
    if get_jwt().get("role") != "Admin":
        return jsonify({"error": "Admin access only"}), 403

    applications = OnlineInsuranceApplication.query.order_by(
        OnlineInsuranceApplication.created_at.desc()
    ).all()

    return jsonify({
        "total": len(applications),
        "applications": [
            serialize_application(application)
            for application in applications
        ]
    }), 200


# ADMIN OR OWNING CLIENT: VIEW APPLICATION DETAILS
@applications_bp.route("/<int:application_id>", methods=["GET"])
@jwt_required()
def get_application_details(application_id):
    application = db.session.get(
        OnlineInsuranceApplication,
        application_id
    )

    if not application:
        return jsonify({"error": "Application not found"}), 404

    role = get_jwt().get("role")

    if role == "Admin":
        pass
    elif role == "Client":
        result, error = get_active_client()
        if error:
            return error

        client, customer = result

        if (
            application.user_id != client.user_id
            or application.customer_id != customer.customer_id
        ):
            return jsonify({"error": "Access denied"}), 403
    else:
        return jsonify({"error": "Access denied"}), 403

    return jsonify({
        "application": serialize_application(application)
    }), 200


# ADMIN: REVIEW, APPROVE OR REJECT AN APPLICATION
@applications_bp.route("/<int:application_id>/review", methods=["PATCH"])
@jwt_required()
def review_application(application_id):
    if get_jwt().get("role") != "Admin":
        return jsonify({"error": "Admin access only"}), 403

    application = db.session.get(
        OnlineInsuranceApplication,
        application_id
    )

    if not application:
        return jsonify({"error": "Application not found"}), 404

    data = request.get_json(silent=True) or {}
    status = (data.get("status") or "").strip()
    remarks = (data.get("admin_remarks") or "").strip()

    if status not in ALLOWED_STATUSES:
        return jsonify({
            "error": "Status must be Under Review, Approved or Rejected"
        }), 400

    if status == "Rejected" and not remarks:
        return jsonify({
            "error": "Please provide a reason when rejecting an application"
        }), 400

    try:
        reviewer_id = int(get_jwt_identity())
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid Admin identity"}), 401

    reviewer = db.session.get(User, reviewer_id)
    if not reviewer or reviewer.role != "Admin":
        return jsonify({"error": "Valid Admin account not found"}), 403

    application.status = status
    application.admin_remarks = remarks or None
    application.reviewed_by = reviewer.user_id
    application.reviewed_at = datetime.utcnow()

    try:
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Unable to update application"}), 500

    return jsonify({
        "message": f"Application marked as {status}",
        "application": serialize_application(application)
    }), 200
