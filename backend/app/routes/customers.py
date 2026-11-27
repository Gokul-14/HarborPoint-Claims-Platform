from flask import Blueprint, request, jsonify
from app import db
from app.models import Customer
from app.customer_credentials import create_client_credentials
from app.auth_utils import role_required
from sqlalchemy.exc import IntegrityError

customers_bp = Blueprint("customers", __name__)


def customer_to_dict(customer):
    return {
        "customer_id": customer.customer_id,
        "customer_code": customer.customer_code,
        "customer_name": customer.customer_name,
        "email": customer.email,
        "phone": customer.phone,
        "address": customer.address,
        "policy_count": len(customer.policies),
        "policies": [
            {
                "policy_id": policy.policy_id,
                "policy_number": policy.policy_number,
                "policy_name": policy.policy_name,
                "customer_id": policy.customer_id,
                "customer_name": policy.customer_name,
                "policy_type": policy.policy_type,
                "policy_details": policy.policy_details or {},
                "coverage_amount": float(policy.coverage_amount or 0),
                "start_date": (
                    policy.start_date.isoformat()
                    if policy.start_date else None
                ),
                "end_date": (
                    policy.end_date.isoformat()
                    if policy.end_date else None
                ),
                "status": policy.status
            }
            for policy in customer.policies
        ]
    }

# GET ALL CUSTOMERS
@customers_bp.route("/", methods=["GET"])
@role_required("Admin", "Manager", "Adjuster")
def get_customers():
    customers = Customer.query.order_by(
        Customer.customer_id.desc()
    ).all()

    return jsonify({
        "total_customers": len(customers),
        "customers": [customer_to_dict(c) for c in customers]
    }), 200


# GET ONE CUSTOMER
@customers_bp.route("/<int:customer_id>", methods=["GET"])
@role_required("Admin", "Manager", "Adjuster")
def get_customer(customer_id):
    customer = db.session.get(Customer, customer_id)

    if not customer:
        return jsonify({"error": "Customer not found"}), 404

    return jsonify(customer_to_dict(customer)), 200


# CREATE CUSTOMER
@customers_bp.route("/", methods=["POST"])
@role_required("Admin")
def create_customer():
    data = request.get_json(silent=True) or {}

    name = (data.get("customer_name") or "").strip()

    if not name:
        return jsonify({"error": "Customer name is required"}), 400

    customer = Customer(
        customer_code="TEMP",
        customer_name=name,
        email=(data.get("email") or "").strip() or None,
        phone=(data.get("phone") or "").strip() or None,
        address=(data.get("address") or "").strip() or None
    )

    try:
        db.session.add(customer)
        db.session.flush()

        customer.customer_code = f"CUST-{customer.customer_id:04d}"
        credentials = create_client_credentials(customer)

        db.session.commit()

        return jsonify({
            "message": "Customer created successfully",
            "customer": customer_to_dict(customer),
            "credentials": credentials
        }), 201

    except IntegrityError:
        db.session.rollback()
        return jsonify({"error": "Customer could not be created"}), 409

    except Exception:
        db.session.rollback()
        return jsonify({"error": "Unable to create customer"}), 500


# UPDATE CUSTOMER
@customers_bp.route("/<int:customer_id>", methods=["PUT"])
@role_required("Admin")
def update_customer(customer_id):
    customer = db.session.get(Customer, customer_id)

    if not customer:
        return jsonify({"error": "Customer not found"}), 404

    data = request.get_json(silent=True) or {}

    if "customer_name" in data:
        name = (data["customer_name"] or "").strip()
        if not name:
            return jsonify({"error": "Customer name cannot be empty"}), 400
        customer.customer_name = name

    if "email" in data:
        customer.email = (data["email"] or "").strip() or None

    if "phone" in data:
        customer.phone = (data["phone"] or "").strip() or None

    if "address" in data:
        customer.address = (data["address"] or "").strip() or None

    try:
        db.session.commit()
        return jsonify({
            "message": "Customer updated successfully",
            "customer": customer_to_dict(customer)
        }), 200
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Unable to update customer"}), 500
