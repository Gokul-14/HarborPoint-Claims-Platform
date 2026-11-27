
import os

from flask import Flask, jsonify
from flask_sqlalchemy import SQLAlchemy
from flask_cors import CORS
from flask_jwt_extended import JWTManager
from dotenv import load_dotenv

db = SQLAlchemy()
jwt = JWTManager()


def create_app():
    # Load environment variables from backend/.env
    load_dotenv()

    app = Flask(__name__)

    # Database configuration
    app.config["SQLALCHEMY_DATABASE_URI"] = os.getenv("DATABASE_URL")
    app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False

    # JWT configuration
    app.config["JWT_SECRET_KEY"] = os.getenv("JWT_SECRET_KEY")
    app.config["JWT_HEADER_TYPE"] = "Bearer"

    # Check required environment variables
    if not app.config["SQLALCHEMY_DATABASE_URI"]:
        raise RuntimeError("DATABASE_URL is missing from .env")

    if not app.config["JWT_SECRET_KEY"]:
        raise RuntimeError("JWT_SECRET_KEY is missing from .env")

    # Initialize extensions
    db.init_app(app)
    jwt.init_app(app)

    # Import models
    from app.models import TokenBlocklist

    # Reject revoked JWT tokens
    @jwt.token_in_blocklist_loader
    def check_if_token_revoked(jwt_header, jwt_payload):
        jti = jwt_payload["jti"]
        token = TokenBlocklist.query.filter_by(jti=jti).first()
        return token is not None

    # Configurable CORS
    frontend_url = os.getenv(
        "FRONTEND_URL",
        "http://localhost:5173"
    )

    CORS(
        app,
        resources={
            r"/api/*": {
                "origins": [frontend_url]
            }
        }
    )

    # Register API blueprints
    from app.routes.claims import claims_bp
    from app.routes.policies import policies_bp
    from app.routes.adjusters import adjusters_bp
    from app.routes.tasks import tasks_bp
    from app.routes.payments import payments_bp
    from app.routes.auth import auth_bp
    from app.routes.ml import ml_bp
    from app.routes.clients import clients_bp
    from app.routes.customers import customers_bp
    from app.routes.applications import applications_bp
    from app.routes.ocr import ocr_bp

    app.register_blueprint(claims_bp, url_prefix="/api/claims")
    app.register_blueprint(policies_bp, url_prefix="/api/policies")
    app.register_blueprint(adjusters_bp, url_prefix="/api/adjusters")
    app.register_blueprint(tasks_bp, url_prefix="/api/tasks")
    app.register_blueprint(payments_bp, url_prefix="/api/payments")
    app.register_blueprint(auth_bp, url_prefix="/api/auth")
    app.register_blueprint(ml_bp, url_prefix="/api/ml")
    app.register_blueprint(clients_bp, url_prefix="/api/clients")
    app.register_blueprint(customers_bp, url_prefix="/api/customers")
    app.register_blueprint(applications_bp, url_prefix="/api/applications")
    app.register_blueprint(ocr_bp, url_prefix="/api/ocr")

    # Root endpoint
    @app.route("/")
    def home():
        return jsonify({
            "message": "HarborPoint Claims Operations Hub API is running"
        })

    # Health endpoint
    @app.route("/health")
    def health():
        return jsonify({
            "status": "healthy"
        }), 200

    return app
