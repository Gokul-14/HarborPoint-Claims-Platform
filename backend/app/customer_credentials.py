import re
import secrets

from app import db
from app.models import User


def create_client_credentials(customer, reset_password=False):
    client = User.query.filter_by(
        customer_id=customer.customer_id,
        role="Client"
    ).first()

    if client:
        if not reset_password:
            return {
                "created": False,
                "linked": True,
                "user_id": client.user_id,
                "username": client.username,
                "email": client.email,
                "password_available": False,
            }

        password = secrets.token_urlsafe(15)
        client.set_password(password)

        return {
            "created": False,
            "linked": True,
            "user_id": client.user_id,
            "username": client.username,
            "email": client.email,
            "password": password,
            "password_available": True,
            "message": "Client password reset successfully.",
        }

    other_link = User.query.filter_by(
        customer_id=customer.customer_id
    ).first()

    if other_link:
        raise ValueError("This customer is linked to another account type.")

    base = re.sub(
        r"[^a-z0-9]",
        "",
        (customer.customer_name or "").lower()
    )[:60] or "customer"

    username = base
    suffix = 1

    while User.query.filter_by(username=username).first():
        username = f"{base[:60]}{customer.customer_id}{suffix if suffix > 1 else ''}"
        suffix += 1

    email = (customer.email or "").strip().lower()

    if not email or User.query.filter(
        db.func.lower(User.email) == email
    ).first():
        email = f"customer-{customer.customer_id}@clients.harborpoint.local"

        while User.query.filter(
            db.func.lower(User.email) == email
        ).first():
            email = (
                f"customer-{customer.customer_id}-{secrets.token_hex(3)}"
                "@clients.harborpoint.local"
            )

    password = secrets.token_urlsafe(15)

    client = User(
        username=username,
        email=email,
        role="Client",
        is_active=True,
        customer_id=customer.customer_id,
    )
    client.set_password(password)

    db.session.add(client)
    db.session.flush()

    return {
        "created": True,
        "linked": True,
        "user_id": client.user_id,
        "username": client.username,
        "email": client.email,
        "password": password,
        "password_available": True,
        "message": "Client login created successfully.",
    }
