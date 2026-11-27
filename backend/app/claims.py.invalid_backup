python - <<'PY'
from pathlib import Path

path = Path("app/routes/claims.py")
content = path.read_text()

if "from app.auth_utils import role_required" not in content:
    content = content.replace(
        "from app.models import Claim",
        "from app.models import Claim\nfrom app.auth_utils import role_required"
    )

routes = {
    '@claims_bp.route("/", methods=["GET"])\ndef get_claims':
        '@claims_bp.route("/", methods=["GET"])\n@role_required("Admin", "Manager", "Adjuster")\ndef get_claims',

    '@claims_bp.route("/<int:claim_id>", methods=["GET"])\ndef get_claim':
        '@claims_bp.route("/<int:claim_id>", methods=["GET"])\n@role_required("Admin", "Manager", "Adjuster")\ndef get_claim',

    '@claims_bp.route("/", methods=["POST"])\ndef create_claim':
        '@claims_bp.route("/", methods=["POST"])\n@role_required("Admin", "Manager")\ndef create_claim',

    '@claims_bp.route("/<int:claim_id>", methods=["PUT"])\ndef update_claim':
        '@claims_bp.route("/<int:claim_id>", methods=["PUT"])\n@role_required("Admin", "Manager")\ndef update_claim',

    '@claims_bp.route("/<int:claim_id>", methods=["DELETE"])\ndef delete_claim':
        '@claims_bp.route("/<int:claim_id>", methods=["DELETE"])\n@role_required("Admin")\ndef delete_claim'
}

for old, new in routes.items():
    if old not in content:
        raise SystemExit(f"Could not find route: {old}")
    content = content.replace(old, new, 1)

path.write_text(content)
print("Claims API permissions added successfully.")
PY
