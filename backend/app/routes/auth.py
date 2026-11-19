
from flask import Blueprint, request, jsonify

from flask_jwt_extended import (
    create_access_token,
    jwt_required,
    get_jwt_identity,
    get_jwt
)

from app import db
from app.models import User, TokenBlocklist


auth_bp = Blueprint("auth", __name__)


# LOGIN
@auth_bp.route("/login", methods=["POST"])
def login():

    data = request.get_json() or {}

    username = data.get("username")
    password = data.get("password")

    if not username or not password:
        return jsonify({
            "error": "Username and password are required"
        }), 400

    user = User.query.filter_by(
        username=username
    ).first()

    if not user or not user.check_password(password):
        return jsonify({
            "error": "Invalid username or password"
        }), 401

    if not user.is_active:
        return jsonify({
            "error": "Account is inactive"
        }), 403

    access_token = create_access_token(
        identity=str(user.user_id),
        additional_claims={
            "role": user.role
        }
    )

    return jsonify({
        "message": "Login successful",
        "access_token": access_token,
        "user": {
            "user_id": user.user_id,
            "username": user.username,
            "email": user.email,
            "role": user.role
        }
    }), 200


# CURRENT LOGGED-IN USER
@auth_bp.route("/me", methods=["GET"])
@jwt_required()
def get_current_user():

    user_id = get_jwt_identity()

    user = db.session.get(User, int(user_id))

    if not user or not user.is_active:
        return jsonify({
            "error": "User not found or inactive"
        }), 404

    return jsonify({
        "user_id": user.user_id,
        "username": user.username,
        "email": user.email,
        "role": user.role
    }), 200


# LOGOUT - REVOKE CURRENT JWT
@auth_bp.route("/logout", methods=["POST"])
@jwt_required()
def logout():

    jwt_data = get_jwt()

    token = TokenBlocklist(
        jti=jwt_data["jti"]
    )

    db.session.add(token)
    db.session.commit()

    return jsonify({
        "message": "Logout successful. Token revoked."
    }), 200
