
from getpass import getpass
from app import create_app, db
from app.models import User

app = create_app()

with app.app_context():
    email = input("Enter your admin email: ").strip()

    user = User.query.filter_by(email=email).first()

    if not user:
        print("Admin account not found.")
    elif user.role != "Admin":
        print("This account is not an Admin account.")
    else:
        new_password = getpass("Enter new password: ")
        confirm_password = getpass("Confirm new password: ")

        if len(new_password) < 12:
            print("Password must contain at least 12 characters.")
        elif new_password != confirm_password:
            print("Passwords do not match.")
        else:
            user.set_password(new_password)
            db.session.commit()

            print("Admin password reset successfully.")
            print("Your login username is:", user.username)
