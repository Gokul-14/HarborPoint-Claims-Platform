
from app import db
from sqlalchemy.dialects.postgresql import JSONB

from werkzeug.security import generate_password_hash, check_password_hash



class Customer(db.Model):
    __tablename__ = "customers"

    customer_id = db.Column(db.Integer, primary_key=True)
    customer_code = db.Column(db.String(30), unique=True, nullable=False)
    customer_name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(150))
    phone = db.Column(db.String(30))
    address = db.Column(db.Text)
    created_at = db.Column(
        db.DateTime,
        server_default=db.func.current_timestamp()
    )

    policies = db.relationship("Policy", back_populates="customer")


class Policy(db.Model):
    __tablename__ = "policies"

    policy_id = db.Column(db.Integer, primary_key=True)
    customer_id = db.Column(
        db.Integer,
        db.ForeignKey("customers.customer_id"),
        nullable=True
    )
    customer = db.relationship("Customer", back_populates="policies")
    policy_number = db.Column(db.String(30), unique=True, nullable=False)
    policy_name = db.Column(db.String(150), nullable=False)
    customer_name = db.Column(db.String(120), nullable=False)
    policy_type = db.Column(db.String(50), nullable=False)
    policy_details = db.Column(JSONB, nullable=False, default=dict)
    coverage_amount = db.Column(db.Numeric(12, 2), nullable=False)
    start_date = db.Column(db.Date, nullable=False)
    end_date = db.Column(db.Date, nullable=False)
    status = db.Column(db.String(20))
    created_at = db.Column(db.DateTime)


class Adjuster(db.Model):
    __tablename__ = "adjusters"

    adjuster_id = db.Column(db.Integer, primary_key=True)
    full_name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(150), unique=True, nullable=False)
    phone = db.Column(db.String(20))
    department = db.Column(db.String(50))
    active = db.Column(db.Boolean)
    user_id = db.Column(
        db.Integer,
        db.ForeignKey("users.user_id"),
        unique=True,
        nullable=True
    )
    created_at = db.Column(db.DateTime)


class Claim(db.Model):
    __tablename__ = "claims"

    claim_id = db.Column(db.Integer, primary_key=True)
    claim_number = db.Column(db.String(30), unique=True, nullable=False)
    policy_id = db.Column(
        db.Integer,
        db.ForeignKey("policies.policy_id"),
        nullable=False
    )
    incident_date = db.Column(db.Date, nullable=False)
    filed_date = db.Column(db.Date)
    claim_amount = db.Column(db.Numeric(12, 2), nullable=False)
    description = db.Column(db.Text)
    status = db.Column(db.String(30))
    created_at = db.Column(db.DateTime)


class Task(db.Model):
    __tablename__ = "tasks"

    task_id = db.Column(db.Integer, primary_key=True)
    claim_id = db.Column(
        db.Integer,
        db.ForeignKey("claims.claim_id"),
        nullable=False
    )
    adjuster_id = db.Column(
        db.Integer,
        db.ForeignKey("adjusters.adjuster_id")
    )
    title = db.Column(db.String(150), nullable=False)
    description = db.Column(db.Text)
    due_date = db.Column(db.Date)
    priority = db.Column(db.String(20))
    status = db.Column(db.String(30))
    created_at = db.Column(db.DateTime)


class Payment(db.Model):
    __tablename__ = "payments"

    payment_id = db.Column(db.Integer, primary_key=True)
    claim_id = db.Column(
        db.Integer,
        db.ForeignKey("claims.claim_id"),
        nullable=False
    )
    amount = db.Column(db.Numeric(12, 2), nullable=False)
    payment_date = db.Column(db.Date)
    payment_method = db.Column(db.String(30))
    payment_status = db.Column(db.String(30))
    created_at = db.Column(db.DateTime)


class User(db.Model):
    __tablename__ = "users"

    user_id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(80), unique=True, nullable=False)
    email = db.Column(db.String(150), unique=True, nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(20), nullable=False, default="Adjuster")
    is_active = db.Column(db.Boolean, nullable=False, default=True)

    def set_password(self, password):
        self.password_hash = generate_password_hash(password)

    def check_password(self, password):
        return check_password_hash(self.password_hash, password)


class TokenBlocklist(db.Model):
    __tablename__ = "token_blocklist"

    id = db.Column(db.BigInteger, primary_key=True)
    jti = db.Column(db.String(36), unique=True, nullable=False)
    revoked_at = db.Column(
        db.DateTime,
        server_default=db.func.current_timestamp()
    )
