from functools import wraps
from flask import jsonify
from flask_jwt_extended import (
    verify_jwt_in_request,
    get_jwt,
    get_jwt_identity
)
from app.models import User


def role_required(*allowed_roles):
    def decorator(function):
        @wraps(function)
        def wrapper(*args, **kwargs):
            verify_jwt_in_request()

            identity = get_jwt_identity()
            token_claims = get_jwt()
            try:
                user_id = int(identity)
            except (ValueError, TypeError):
                return jsonify({"error": "Invalid authentication"}), 401

            user = db_user = User.query.filter_by(user_id=user_id).first()

            if not user or not user.is_active:
                return jsonify({"error": "Account is inactive or unavailable"}), 403

            # Reject old tokens if the user's role has changed.
            if token_claims.get("role") != user.role:
                return jsonify({"error": "Role changed. Please log in again."}), 403

            if user.role not in allowed_roles:
                return jsonify({
                    "error": "Access denied",
                    "message": "You do not have permission"
                }), 403

            return function(*args, **kwargs)

        return wrapper
    return decorator
