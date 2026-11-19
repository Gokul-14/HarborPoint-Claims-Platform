from getpass import getpass
from app import create_app, db
from app.models import User

app = create_app()

with app.app_context():
    username = input("Enter admin username: ").strip()
    email = input("Enter admin email: ").strip()
    password = getpass("Enter admin password: ")
    confirm_password = getpass("Confirm admin password: ")

    if not username or not email or not password:
        print("All fields are required.")
    elif password != confirm_password:
        print("Passwords do not match.")
    elif len(password) < 12:
        print("Password must contain at least 12 characters.")
    elif User.query.filter(
        (User.username == username) | (User.email == email)
    ).first():
        print("Username or email already exists.")
    else:
        admin = User(
            username=username,
            email=email,
            role="Admin",
            is_active=True
        )
        admin.set_password(password)

        db.session.add(admin)
        db.session.commit()

        print("Admin account created successfully.")
