from flask import Blueprint, request, jsonify
import re
import secrets
from flask_jwt_extended import (
    jwt_required,
    get_jwt,
    get_jwt_identity
)
from app import db
from app.models import (User, Customer, Policy, Claim, Task, Payment, PaymentApprovalRequest)

clients_bp = Blueprint("clients", __name__)


# PUBLIC CLIENT REGISTRATION
@clients_bp.route("/register", methods=["POST"])
def register_client():
    data = request.get_json() or {}

    username = (data.get("username") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    if not username or not email or not password:
        return jsonify({
            "error": "Username, email and password are required"
        }), 400

    if len(password) < 8:
        return jsonify({
            "error": "Password must contain at least 8 characters"
        }), 400

    existing = User.query.filter(
        db.or_(User.username == username, User.email == email)
    ).first()

    if existing:
        return jsonify({
            "error": "Username or email already exists"
        }), 409

    client = User(
        username=username,
        email=email,
        role="Client",
        is_active=False
    )
    client.set_password(password)

    try:
        db.session.add(client)
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Unable to register client"}), 500

    return jsonify({
        "message": "Registration successful. Waiting for company verification.",
        "client_id": client.user_id,
        "status": "Pending Verification"
    }), 201


# COMPANY: CLIENT LIST AND STATISTICS
@clients_bp.route("/", methods=["GET"])
@jwt_required()
def get_clients():
    role = get_jwt().get("role")

    if role not in ["Admin", "Manager"]:
        return jsonify({"error": "Access denied"}), 403

    clients = User.query.filter_by(role="Client").order_by(
        User.user_id.desc()
    ).all()

    return jsonify({
        "total_clients": len(clients),
        "active_clients": sum(1 for c in clients if c.is_active),
        "pending_clients": sum(1 for c in clients if not c.is_active),
        "clients": [
            {
                "user_id": c.user_id,
                "username": c.username,
                "email": c.email,
                "customer_id": c.customer_id,
                "status": "Active" if c.is_active else "Pending Verification"
            }
            for c in clients
        ]
    }), 200


# COMPANY: VERIFY CLIENT
@clients_bp.route("/<int:user_id>/verify", methods=["PATCH"])
@jwt_required()
def verify_client(user_id):
    role = get_jwt().get("role")

    if role not in ["Admin", "Manager"]:
        return jsonify({"error": "Access denied"}), 403

    client = User.query.filter_by(
        user_id=user_id,
        role="Client"
    ).first()

    if not client:
        return jsonify({"error": "Client not found"}), 404

    client.is_active = True
    db.session.commit()

    return jsonify({
        "message": "Client verified successfully",
        "client_id": client.user_id,
        "status": "Active"
    }), 200


# CLIENT PORTAL: CURRENT CLIENT'S CUSTOMER, POLICIES AND CLAIMS
@clients_bp.route("/me", methods=["GET"])
@jwt_required()
def get_my_client_portal():
    jwt_data = get_jwt()

    if jwt_data.get("role") != "Client":
        return jsonify({"error": "Client access only"}), 403

    try:
        user_id = int(get_jwt_identity())
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid user identity"}), 401

    client = db.session.get(User, user_id)

    if not client or client.role != "Client" or not client.is_active:
        return jsonify({"error": "Active client account not found"}), 404

    if not client.customer_id:
        return jsonify({
            "linked": False,
            "message": "Your account is not linked to a customer record yet.",
            "customer": None,
            "policies": [],
            "total_policies": 0,
            "total_claims": 0
        }), 200

    customer = db.session.get(Customer, client.customer_id)

    if not customer:
        return jsonify({"error": "Linked customer record was not found"}), 404

    policies = Policy.query.filter_by(
        customer_id=customer.customer_id
    ).order_by(Policy.policy_id.desc()).all()

    policy_results = []
    total_claims = 0

    for policy in policies:
        claims = Claim.query.filter_by(
            policy_id=policy.policy_id
        ).order_by(Claim.claim_id.desc()).all()

        claim_results = []

        for claim in claims:
            latest_task = Task.query.filter_by(
                claim_id=claim.claim_id
            ).order_by(Task.task_id.desc()).first()

            latest_request = PaymentApprovalRequest.query.filter_by(
                claim_id=claim.claim_id
            ).order_by(PaymentApprovalRequest.request_id.desc()).first()

            latest_payment = Payment.query.filter_by(
                claim_id=claim.claim_id
            ).order_by(Payment.payment_id.desc()).first()

            claim_results.append({
                "claim_id": claim.claim_id,
                "claim_number": claim.claim_number,
                "incident_date": (
                    claim.incident_date.isoformat()
                    if claim.incident_date else None
                ),
                "filed_date": (
                    claim.filed_date.isoformat()
                    if claim.filed_date else None
                ),
                "claim_amount": float(claim.claim_amount or 0),
                "description": claim.description,
                "status": claim.status,
                "task_status": latest_task.status if latest_task else None,
                "adjuster_assigned": bool(
                    latest_task and latest_task.adjuster_id
                ),
                "task_submitted_at": (
                    latest_task.submitted_at.isoformat()
                    if latest_task and latest_task.submitted_at else None
                ),
                "payment_request_status": (
                    latest_request.request_status if latest_request else None
                ),
                "payment_status": (
                    latest_payment.payment_status if latest_payment else None
                ),
                "payment_id": (
                    latest_payment.payment_id if latest_payment else None
                )
            })

        total_claims += len(claim_results)

        policy_results.append({
            "policy_id": policy.policy_id,
            "policy_number": policy.policy_number,
            "policy_name": policy.policy_name,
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
            "status": policy.status,
            "claims": claim_results
        })

    return jsonify({
        "linked": True,
        "customer": {
            "customer_id": customer.customer_id,
            "customer_code": customer.customer_code,
            "customer_name": customer.customer_name,
            "email": customer.email,
            "phone": customer.phone,
            "address": customer.address
        },
        "policies": policy_results,
        "total_policies": len(policy_results),
        "total_claims": total_claims
    }), 200


# ADMIN: LINK OR UNLINK A CLIENT LOGIN TO A CUSTOMER
@clients_bp.route("/<int:user_id>/customer", methods=["PUT"])
@jwt_required()
def link_client_customer(user_id):
    if get_jwt().get("role") != "Admin":
        return jsonify({"error": "Admin access only"}), 403

    client = User.query.filter_by(
        user_id=user_id,
        role="Client"
    ).first()

    if not client:
        return jsonify({"error": "Client account not found"}), 404

    data = request.get_json(silent=True) or {}

    if "customer_id" not in data:
        return jsonify({"error": "customer_id is required"}), 400

    raw_customer_id = data.get("customer_id")

    # Explicit null unlinks the customer.
    if raw_customer_id is None:
        client.customer_id = None
        db.session.commit()
        return jsonify({
            "message": "Customer link removed",
            "client_id": client.user_id,
            "customer_id": None
        }), 200

    try:
        customer_id = int(raw_customer_id)
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid customer_id"}), 400

    customer = db.session.get(Customer, customer_id)

    if not customer:
        return jsonify({"error": "Customer not found"}), 404

    existing_link = User.query.filter(
        User.customer_id == customer_id,
        User.user_id != client.user_id
    ).first()

    if existing_link:
        return jsonify({
            "error": "This customer is already linked to another login"
        }), 409

    client.customer_id = customer.customer_id

    try:
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Unable to save customer link"}), 500

    return jsonify({
        "message": "Client linked to customer successfully",
        "client_id": client.user_id,
        "customer_id": customer.customer_id,
        "customer_code": customer.customer_code,
        "customer_name": customer.customer_name
    }), 200


# ADMIN: GENERATE OR RETRIEVE CUSTOMER CLIENT LOGIN CREDENTIALS
@clients_bp.route("/customer/<int:customer_id>/credentials", methods=["POST"])
@jwt_required()
def generate_customer_credentials(customer_id):
    if get_jwt().get("role") != "Admin":
        return jsonify({"error": "Admin access only"}), 403

    customer = db.session.get(Customer, customer_id)

    if not customer:
        return jsonify({"error": "Customer not found"}), 404

    # Reuse an account already linked to this customer.
    existing_client = User.query.filter_by(
        customer_id=customer_id,
        role="Client"
    ).first()

    if existing_client:
        # Generate a fresh password whenever Admin clicks ID.
        temporary_password = secrets.token_urlsafe(15)
        existing_client.set_password(temporary_password)

        try:
            db.session.commit()
        except Exception:
            db.session.rollback()
            return jsonify({
                "error": "Unable to generate a new customer password."
            }), 500

        return jsonify({
            "created": False,
            "linked": True,
            "user_id": existing_client.user_id,
            "username": existing_client.username,
            "email": existing_client.email,
            "password": temporary_password,
            "password_available": True,
            "message": "A new customer password was generated successfully."
        }), 200

    # Never take over an account linked to another customer.
    other_link = User.query.filter_by(
        customer_id=customer_id
    ).first()

    if other_link:
        return jsonify({
            "error": "This customer is linked to another account type."
        }), 409

    # Build a readable, unique username.
    base_username = re.sub(
        r"[^a-z0-9]",
        "",
        (customer.customer_name or "").lower()
    )[:60] or "customer"

    username = base_username
    suffix = 1

    while User.query.filter_by(username=username).first():
        username = f"{base_username[:65]}{customer_id if suffix == 1 else customer_id + suffix - 1}"
        suffix += 1

    # Use the customer's email only if it is not already registered.
    customer_email = (customer.email or "").strip().lower()
    email_exists = (
        User.query.filter(
            db.func.lower(User.email) == customer_email
        ).first()
        if customer_email else None
    )

    if customer_email and not email_exists:
        login_email = customer_email
    else:
        login_email = f"customer-{customer_id}@clients.harborpoint.local"

        while User.query.filter(
            db.func.lower(User.email) == login_email
        ).first():
            login_email = (
                f"customer-{customer_id}-{secrets.token_hex(3)}"
                "@clients.harborpoint.local"
            )

    # Generate a strong password. Only its hash is stored.
    temporary_password = secrets.token_urlsafe(15)

    client = User(
        username=username,
        email=login_email,
        role="Client",
        is_active=True,
        customer_id=customer_id
    )
    client.set_password(temporary_password)

    try:
        db.session.add(client)
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({
            "error": "Unable to create Client login. Please try again."
        }), 500

    return jsonify({
        "created": True,
        "linked": True,
        "user_id": client.user_id,
        "username": client.username,
        "email": client.email,
        "password": temporary_password,
        "password_available": True,
        "message": "Client login created successfully."
    }), 201


# ADMIN: RESET A CUSTOMER CLIENT LOGIN PASSWORD
@clients_bp.route("/customer/<int:customer_id>/credentials/reset", methods=["POST"])
@jwt_required()
def reset_customer_credentials(customer_id):
    if get_jwt().get("role") != "Admin":
        return jsonify({"error": "Admin access only"}), 403

    customer = db.session.get(Customer, customer_id)
    if not customer:
        return jsonify({"error": "Customer not found"}), 404

    from app.customer_credentials import create_client_credentials

    try:
        credentials = create_client_credentials(
            customer,
            reset_password=True
        )
        db.session.commit()

        return jsonify({
            **credentials,
            "message": "Customer login password generated successfully."
        }), 200

    except Exception:
        db.session.rollback()
        return jsonify({
            "error": "Unable to reset customer password."
        }), 500
