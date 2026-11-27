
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


class ClaimAttachment(db.Model):
    __tablename__ = "claim_attachments"

    attachment_id = db.Column(db.Integer, primary_key=True)
    claim_id = db.Column(
        db.Integer,
        db.ForeignKey("claims.claim_id"),
        nullable=False
    )
    attachment_type = db.Column(db.String(40), nullable=False)
    original_filename = db.Column(db.String(255), nullable=False)
    stored_filename = db.Column(db.String(255), nullable=False)
    mime_type = db.Column(db.String(100), nullable=False)
    created_at = db.Column(
        db.DateTime,
        server_default=db.func.current_timestamp()
    )




class CustomerDocument(db.Model):
    __tablename__ = "customer_documents"

    document_id = db.Column(db.Integer, primary_key=True)
    customer_id = db.Column(
        db.Integer,
        db.ForeignKey("customers.customer_id", ondelete="CASCADE"),
        nullable=False
    )
    document_type = db.Column(db.String(50), nullable=False)
    original_filename = db.Column(db.String(255), nullable=False)
    stored_filename = db.Column(db.String(255), nullable=False)
    mime_type = db.Column(db.String(100), nullable=False)
    created_at = db.Column(
        db.DateTime,
        server_default=db.func.current_timestamp()
    )
    __table_args__ = (
        db.UniqueConstraint(
            "customer_id", "document_type",
            name="uq_customer_document_type"
        ),
    )


class PolicyAttachment(db.Model):
    __tablename__ = "policy_attachments"

    attachment_id = db.Column(db.Integer, primary_key=True)
    policy_id = db.Column(
        db.Integer,
        db.ForeignKey("policies.policy_id", ondelete="CASCADE"),
        nullable=False
    )
    attachment_type = db.Column(db.String(50), nullable=False)
    original_filename = db.Column(db.String(255), nullable=False)
    stored_filename = db.Column(db.String(255), nullable=False)
    mime_type = db.Column(db.String(100), nullable=False)
    created_at = db.Column(
        db.DateTime,
        server_default=db.func.current_timestamp()
    )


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
    recommended_amount = db.Column(db.Numeric(12, 2))
    adjuster_photo = db.Column(db.String(255))
    vehicle_inspection_photo = db.Column(db.String(255))
    submitted_at = db.Column(db.DateTime)
    rejected_at = db.Column(db.DateTime)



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

    # Payment execution details
    upi_id = db.Column(db.String(150), nullable=True)
    transaction_reference = db.Column(db.String(150), nullable=True)
    bank_account_number = db.Column(db.String(50), nullable=True)
    bank_ifsc = db.Column(db.String(20), nullable=True)
    cheque_number = db.Column(db.String(50), nullable=True)
    cash_receipt_details = db.Column(db.Text, nullable=True)
    payment_details = db.Column(db.Text, nullable=True)


class PaymentApprovalRequest(db.Model):
    __tablename__ = "payment_approval_requests"

    request_id = db.Column(db.Integer, primary_key=True)
    task_id = db.Column(
        db.Integer,
        db.ForeignKey("tasks.task_id"),
        nullable=False,
        unique=True
    )
    claim_id = db.Column(
        db.Integer,
        db.ForeignKey("claims.claim_id"),
        nullable=False
    )
    amount = db.Column(db.Numeric(12, 2), nullable=False)
    payment_date = db.Column(db.Date)
    payment_method = db.Column(db.String(30), nullable=False)
    requested_payment_status = db.Column(
        db.String(30),
        nullable=False,
        default="Pending"
    )
    request_status = db.Column(
        db.String(20),
        nullable=False,
        default="Pending"
    )
    original_filename = db.Column(db.String(255))
    stored_filename = db.Column(db.String(255))
    mime_type = db.Column(db.String(100))
    requested_by = db.Column(db.Integer, db.ForeignKey("users.user_id"))
    approved_by = db.Column(db.Integer, db.ForeignKey("users.user_id"))
    payment_id = db.Column(
        db.Integer,
        db.ForeignKey("payments.payment_id"),
        unique=True
    )
    created_at = db.Column(
        db.DateTime,
        nullable=False,
        server_default=db.func.current_timestamp()
    )
    approved_at = db.Column(db.DateTime)


class User(db.Model):
    __tablename__ = "users"

    user_id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(80), unique=True, nullable=False)
    email = db.Column(db.String(150), unique=True, nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(20), nullable=False, default="Adjuster")
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    customer_id = db.Column(
        db.Integer,
        db.ForeignKey("customers.customer_id"),
        nullable=True
    )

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


class OnlineInsuranceApplication(db.Model):
    __tablename__ = "online_insurance_applications"

    application_id = db.Column(db.Integer, primary_key=True)

    application_number = db.Column(
        db.String(40),
        unique=True,
        nullable=False
    )

    user_id = db.Column(
        db.Integer,
        db.ForeignKey("users.user_id"),
        nullable=False
    )

    customer_id = db.Column(
        db.Integer,
        db.ForeignKey("customers.customer_id"),
        nullable=False
    )

    insurance_type = db.Column(db.String(50), nullable=False)
    applicant_name = db.Column(db.String(120), nullable=False)
    applicant_email = db.Column(db.String(150), nullable=False)
    applicant_phone = db.Column(db.String(30), nullable=False)

    application_data = db.Column(
        JSONB,
        nullable=False,
        default=dict
    )

    status = db.Column(
        db.String(30),
        nullable=False,
        default="Pending"
    )

    admin_remarks = db.Column(db.Text)

    reviewed_by = db.Column(
        db.Integer,
        db.ForeignKey("users.user_id"),
        nullable=True
    )

    reviewed_at = db.Column(db.DateTime)

    created_at = db.Column(
        db.DateTime,
        nullable=False,
        server_default=db.func.current_timestamp()
    )

    updated_at = db.Column(
        db.DateTime,
        nullable=False,
        server_default=db.func.current_timestamp(),
        onupdate=db.func.current_timestamp()
    )
