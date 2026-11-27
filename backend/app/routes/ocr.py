
from flask import Blueprint, jsonify, current_app, request

from app.auth_utils import role_required

from app.services.customer_ocr_service import (
    verify_uploaded_customer_document,
    verify_customer_file,
    verify_new_customer_file,
    extract_new_customer_aadhaar,
    extract_new_customer_pan,
)


ocr_bp = Blueprint("ocr", __name__)


@ocr_bp.route(
    "/customers/<int:customer_id>/verify/<string:document_type>",
    methods=["POST"]
)
@role_required("Admin", "Adjuster")
def verify_customer_document_route(customer_id, document_type):
    try:
        result = verify_uploaded_customer_document(
            customer_id,
            document_type
        )

        return jsonify({
            "message": "OCR verification completed",
            "verification": result
        }), 200

    except LookupError as error:
        return jsonify({"error": str(error)}), 404

    except ValueError as error:
        return jsonify({"error": str(error)}), 400

    except FileNotFoundError:
        return jsonify({
            "error": "Uploaded customer document file not found."
        }), 404

    except Exception:
        current_app.logger.exception(
            "Customer document OCR verification failed."
        )

        return jsonify({
            "error": "OCR verification failed. Please try again."
        }), 500


@ocr_bp.route(
    "/customers/<int:customer_id>/verify-selected/<string:document_type>",
    methods=["POST"]
)
@role_required("Admin", "Adjuster")
def verify_selected_customer_document_route(customer_id, document_type):
    try:
        uploaded_file = request.files.get("document")

        result = verify_customer_file(
            customer_id,
            document_type,
            uploaded_file
        )

        return jsonify({
            "message": "Selected customer document OCR verification completed",
            "verification": result
        }), 200

    except LookupError as error:
        return jsonify({"error": str(error)}), 404

    except ValueError as error:
        return jsonify({"error": str(error)}), 400

    except Exception:
        current_app.logger.exception(
            "Selected customer document OCR verification failed."
        )

        return jsonify({
            "error": "Selected document OCR verification failed. Please try again."
        }), 500


@ocr_bp.route(
    "/customers/verify-new/<string:document_type>",
    methods=["POST"]
)
@role_required("Admin", "Adjuster")
def verify_new_customer_document_route(document_type):
    try:
        customer_name = request.form.get("customer_name", "")
        customer_address = request.form.get("customer_address", "")
        uploaded_file = request.files.get("document")

        result = verify_new_customer_file(
            customer_name=customer_name,
            customer_address=customer_address,
            document_type=document_type,
            uploaded_file=uploaded_file
        )

        return jsonify({
            "message": "New customer document OCR verification completed",
            "verification": result
        }), 200

    except ValueError as error:
        return jsonify({"error": str(error)}), 400

    except Exception:
        current_app.logger.exception(
            "New customer document OCR verification failed."
        )

        return jsonify({
            "error": "New customer document verification failed. Please try again."
        }), 500


@ocr_bp.route(
    "/customers/extract-aadhaar",
    methods=["POST"]
)
@role_required("Admin", "Adjuster")
def extract_new_customer_aadhaar_route():
    try:
        uploaded_file = request.files.get("document")

        result = extract_new_customer_aadhaar(uploaded_file)

        return jsonify({
            "message": "Aadhaar extraction completed",
            "verification": result
        }), 200

    except ValueError as error:
        return jsonify({"error": str(error)}), 400

    except Exception:
        current_app.logger.exception(
            "New customer Aadhaar extraction failed."
        )

        return jsonify({
            "error": "Aadhaar extraction failed. Please try again."
        }), 500


@ocr_bp.route(
    "/customers/extract-pan",
    methods=["POST"]
)
@role_required("Admin", "Adjuster")
def extract_new_customer_pan_route():
    try:
        uploaded_file = request.files.get("document")

        result = extract_new_customer_pan(uploaded_file)

        return jsonify({
            "message": "PAN extraction completed",
            "verification": result
        }), 200

    except ValueError as error:
        return jsonify({"error": str(error)}), 400

    except Exception:
        current_app.logger.exception(
            "New customer PAN extraction failed."
        )

        return jsonify({
            "error": "PAN extraction failed. Please try again."
        }), 500
