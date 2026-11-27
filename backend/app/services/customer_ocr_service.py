
from PIL import Image, ImageOps, ImageEnhance
import pytesseract
import re

from pdf2image import convert_from_path
from pathlib import Path
from tempfile import TemporaryDirectory

from app.models import Customer, CustomerDocument

from app.services.ocr_service import (
    extract_text_from_file,
    extract_name_field,
    extract_address_field,
    detect_document_type,
    verify_customer_document,
)


UPLOAD_ROOT = Path(__file__).resolve().parents[2] / "uploads"


SUPPORTED_DOCUMENTS = {
    "aadhaar",
    "pan",
    "bank_passbook",
}


IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
SUPPORTED_EXTENSIONS = IMAGE_EXTENSIONS | {".pdf"}


def extract_new_customer_aadhaar(uploaded_file):
    """Extract Aadhaar name from left side and address from right side."""

    if not uploaded_file or not uploaded_file.filename:
        raise ValueError("Please select an Aadhaar document.")

    extension = Path(uploaded_file.filename).suffix.lower()

    if extension not in SUPPORTED_EXTENSIONS:
        raise ValueError(
            "Only JPG, JPEG, PNG, WEBP and PDF files are supported."
        )

    uploaded_file.stream.seek(0, 2)
    file_size = uploaded_file.stream.tell()
    uploaded_file.stream.seek(0)

    maximum = (
        10 * 1024 * 1024
        if extension == ".pdf"
        else 5 * 1024 * 1024
    )

    if file_size == 0 or file_size > maximum:
        raise ValueError("Aadhaar document file size is invalid.")

    with TemporaryDirectory() as temporary_folder:
        folder = Path(temporary_folder)
        temporary_path = folder / f"aadhaar{extension}"

        uploaded_file.save(temporary_path)
        uploaded_file.stream.seek(0)

        full_text = extract_text_from_file(temporary_path)

        if not full_text:
            return {
                "document_type": "aadhaar",
                "overall_status": "Manual Review",
                "extracted_name": None,
                "extracted_address": None,
                "message": (
                    "No readable text was detected. "
                    "Please upload a clearer Aadhaar document."
                )
            }

        detected_type = detect_document_type(full_text)

        if detected_type and detected_type != "aadhaar":
            return {
                "document_type": detected_type,
                "overall_status": "Mismatch",
                "extracted_name": None,
                "extracted_address": None,
                "message": (
                    "The uploaded document does not appear to be "
                    "an Aadhaar document."
                )
            }

        if not detected_type:
            return {
                "document_type": None,
                "overall_status": "Manual Review",
                "extracted_name": None,
                "extracted_address": None,
                "message": "Could not identify this document as Aadhaar."
            }

        if extension in IMAGE_EXTENSIONS:
            with Image.open(temporary_path) as original:
                image = original.convert("RGB")

                width, height = image.size

                if width > height * 1.5:
                    middle = width // 2

                    left_path = folder / "aadhaar_name.png"
                    right_path = folder / "aadhaar_address.png"

                    image.crop(
                        (0, 0, middle + 10, height)
                    ).save(left_path)

                    image.crop(
                        (middle - 10, 0, width, height)
                    ).save(right_path)

                    name_text = extract_text_from_file(left_path)
                    address_text = extract_text_from_file(right_path)

                else:
                    name_text = full_text
                    address_text = full_text

        else:
            name_text = full_text
            address_text = full_text

        extracted_name = extract_name_field(name_text)
        extracted_address = extract_address_field(address_text)

    if not extracted_name or not extracted_address:
        return {
            "document_type": "aadhaar",
            "overall_status": "Manual Review",
            "extracted_name": extracted_name,
            "extracted_address": extracted_address,
            "message": (
                "Aadhaar detected, but name or address extraction "
                "needs manual review."
            )
        }

    return {
        "document_type": "aadhaar",
        "overall_status": "Extracted",
        "extracted_name": extracted_name,
        "extracted_address": extracted_address,
        "message": (
            "Aadhaar details extracted. Please review and confirm "
            "the name and address."
        )
    }


def verify_customer_file(customer_id, document_type, uploaded_file):
    """Verify a newly selected file without permanently storing it."""

    document_type = document_type.strip().lower()

    if document_type not in SUPPORTED_DOCUMENTS:
        raise ValueError("Unsupported customer document type.")

    customer = Customer.query.filter_by(
        customer_id=customer_id
    ).first()

    if not customer:
        raise LookupError("Customer not found.")

    if not uploaded_file or not uploaded_file.filename:
        raise ValueError("Please select a document.")

    extension = Path(uploaded_file.filename).suffix.lower()

    if extension not in SUPPORTED_EXTENSIONS:
        raise ValueError(
            "Only JPG, JPEG, PNG, WEBP and PDF files are supported."
        )

    uploaded_file.stream.seek(0, 2)
    file_size = uploaded_file.stream.tell()
    uploaded_file.stream.seek(0)

    maximum = (
        10 * 1024 * 1024
        if extension == ".pdf"
        else 5 * 1024 * 1024
    )

    if file_size == 0 or file_size > maximum:
        raise ValueError("Document file size is invalid.")

    with TemporaryDirectory() as temporary_folder:
        temporary_path = (
            Path(temporary_folder) / f"document{extension}"
        )

        uploaded_file.save(temporary_path)
        uploaded_file.stream.seek(0)

        extracted_text = extract_text_from_file(temporary_path)

        if document_type == "pan":
            pan_image_path = temporary_path

            if extension == ".pdf":
                pages = convert_from_path(
                    str(temporary_path),
                    first_page=1,
                    last_page=1,
                    dpi=300
                )

                if pages:
                    pan_image_path = (
                        Path(temporary_folder) / "pan_page.png"
                    )
                    pages[0].save(pan_image_path, "PNG")
                else:
                    pan_image_path = None

            if pan_image_path:
                pan_text = extract_pan_name_text(
                    pan_image_path,
                    customer.customer_name
                )

                if pan_text:
                    extracted_text = pan_text

    if not extracted_text:
        return {
            "customer_id": customer_id,
            "document_type": document_type,
            "overall_status": "Manual Review",
            "message": (
                "No readable text was detected. "
                "Please review the document."
            ),
        }

    result = verify_customer_document(
        document_type=document_type,
        registered_name=customer.customer_name,
        registered_address=customer.address,
        extracted_text=extracted_text,
    )

    return {
        "customer_id": customer_id,
        "customer_name": customer.customer_name,
        "document_type": document_type,
        "overall_status": result["overall_status"],
        "name_verification": result["name"],
        "address_verification": result["address"],
    }


def verify_uploaded_customer_document(customer_id, document_type):
    """Verify a customer document already stored on the server."""

    document_type = document_type.strip().lower()

    if document_type not in SUPPORTED_DOCUMENTS:
        raise ValueError("Unsupported customer document type.")

    customer = Customer.query.filter_by(
        customer_id=customer_id
    ).first()

    if not customer:
        raise LookupError("Customer not found.")

    document = CustomerDocument.query.filter_by(
        customer_id=customer_id,
        document_type=document_type,
    ).first()

    if not document:
        raise LookupError("Uploaded customer document not found.")

    customer_folder = (
        UPLOAD_ROOT / "customers" / str(customer_id)
    ).resolve()

    document_path = (
        customer_folder / document.stored_filename
    ).resolve()

    if document_path.parent != customer_folder:
        raise ValueError("Invalid document storage path.")

    if not document_path.is_file():
        raise FileNotFoundError("Stored customer document is missing.")

    extracted_text = extract_text_from_file(document_path)

    if not extracted_text:
        return {
            "customer_id": customer_id,
            "document_type": document_type,
            "overall_status": "Manual Review",
            "message": "No readable text was detected.",
        }

    result = verify_customer_document(
        document_type=document_type,
        registered_name=customer.customer_name,
        registered_address=customer.address,
        extracted_text=extracted_text,
    )

    return {
        "customer_id": customer_id,
        "customer_name": customer.customer_name,
        "document_type": document_type,
        "overall_status": result["overall_status"],
        "name_verification": result["name"],
        "address_verification": result["address"],
    }


def extract_pan_name_text(image_path, registered_name):
    """Extract PAN OCR evidence and the printed name from the uploaded image."""

    image = ImageOps.exif_transpose(
        Image.open(image_path)
    ).convert("RGB")

    page_texts = []
    extracted_name = None

    for angle in (0, 90, -90):
        oriented = image.rotate(angle, expand=True)

        raw_text = pytesseract.image_to_string(
            oriented,
            lang="eng",
            config="--oem 3 --psm 6"
        )

        if raw_text.strip():
            page_texts.append(raw_text)

        name = extract_name_field(
            raw_text,
            registered_name
        )

        if name and not extracted_name:
            extracted_name = name

    if extracted_name:
        return (
            "\n".join(page_texts)
            + "\nName\n"
            + extracted_name
        )

    oriented = image.rotate(90, expand=True)

    if oriented.width > 520 and oriented.height > 650:
        crop = oriented.crop((150, 500, 520, 650))

        crop = ImageOps.grayscale(crop)
        crop = ImageEnhance.Contrast(crop).enhance(2)

        crop = crop.resize(
            (crop.width * 4, crop.height * 4)
        )

        raw_text = pytesseract.image_to_string(
            crop,
            lang="eng",
            config="--oem 3 --psm 6"
        )

        extracted_name = extract_name_field(
            "Name\n" + raw_text,
            registered_name
        )

        if extracted_name:
            return (
                "\n".join(page_texts)
                + "\nName\n"
                + extracted_name
            )

    return None


def extract_pan_printed_name(ocr_text):
    """Extract the PAN holder name using the printed Name label."""

    lines = [
        line.strip()
        for line in (ocr_text or "").splitlines()
        if line.strip()
    ]

    excluded = {
        "father", "mother", "spouse", "dob", "date",
        "birth", "permanent", "account", "number",
        "signature", "income", "tax", "department",
        "government", "india", "card", "holder"
    }

    for index, line in enumerate(lines):

        if re.search(
            r"\b(?:father|mother|spouse)(?:'s)?\s+name\b",
            line,
            re.IGNORECASE
        ):
            continue

        match = re.match(
            r"^\s*name\b\s*[:|\-=]?\s*(.*)$",
            line,
            re.IGNORECASE
        )

        if not match:
            continue

        candidate = match.group(1).strip()

        candidates = (
            [candidate]
            if candidate
            else lines[index + 1:index + 3]
        )

        for value in candidates:

            if re.search(
                r"\b(?:father|mother|spouse|dob|date|signature|permanent|account)\b",
                value,
                re.IGNORECASE
            ):
                continue

            words = re.findall(
                r"[A-Za-z][A-Za-z'.-]*",
                value
            )

            if not 2 <= len(words) <= 5:
                continue

            if any(word.lower() in excluded for word in words):
                continue

            return " ".join(words)

    return None


def extract_new_customer_pan(uploaded_file):
    """Extract PAN holder name before customer verification."""

    if not uploaded_file or not uploaded_file.filename:
        raise ValueError("Please select a PAN document.")

    extension = Path(uploaded_file.filename).suffix.lower()

    if extension not in SUPPORTED_EXTENSIONS:
        raise ValueError(
            "Only JPG, JPEG, PNG, WEBP and PDF files are supported."
        )

    uploaded_file.stream.seek(0, 2)
    file_size = uploaded_file.stream.tell()
    uploaded_file.stream.seek(0)

    maximum = (
        10 * 1024 * 1024
        if extension == ".pdf"
        else 5 * 1024 * 1024
    )

    if file_size == 0 or file_size > maximum:
        raise ValueError("PAN document file size is invalid.")

    with TemporaryDirectory() as temporary_folder:

        temporary_path = (
            Path(temporary_folder) / f"pan{extension}"
        )

        uploaded_file.save(temporary_path)
        uploaded_file.stream.seek(0)

        pan_image_path = temporary_path

        if extension == ".pdf":
            pages = convert_from_path(
                str(temporary_path),
                first_page=1,
                last_page=1,
                dpi=300
            )

            if not pages:
                raise ValueError("Could not read the PAN PDF.")

            pan_image_path = (
                Path(temporary_folder) / "pan_page.png"
            )

            pages[0].save(pan_image_path, "PNG")

        with Image.open(pan_image_path) as original:
            image = ImageOps.exif_transpose(
                original
            ).convert("RGB")

        extracted_name = None

        for angle in (0, 90, 180, 270):

            oriented = image.rotate(angle, expand=True)

            processed = ImageOps.grayscale(oriented)
            processed = ImageEnhance.Contrast(
                processed
            ).enhance(2)

            processed = processed.resize(
                (processed.width * 2, processed.height * 2)
            )

            for page_mode in (6, 11):

                raw_text = pytesseract.image_to_string(
                    processed,
                    lang="eng",
                    config=f"--oem 3 --psm {page_mode}"
                )

                extracted_name = extract_pan_printed_name(raw_text)

                if extracted_name:
                    break

            if extracted_name:
                break

    if not extracted_name:
        return {
            "document_type": "pan",
            "overall_status": "Manual Review",
            "extracted_name": None,
            "message": (
                "PAN name could not be extracted. "
                "Please upload a clearer document or review manually."
            )
        }

    return {
        "document_type": "pan",
        "overall_status": "Extracted",
        "extracted_name": extracted_name,
        "message": "PAN name extracted. Please review and confirm."
    }


def verify_new_customer_file(
    customer_name,
    customer_address,
    document_type,
    uploaded_file
):
    """Verify a new customer's uploaded document before customer creation."""

    document_type = str(document_type or "").strip().lower()

    if document_type not in SUPPORTED_DOCUMENTS:
        raise ValueError("Unsupported customer document type.")

    customer_name = str(customer_name or "").strip()
    customer_address = str(customer_address or "").strip()

    if not customer_name:
        raise ValueError(
            "Enter the customer name before uploading documents."
        )

    if document_type != "pan" and not customer_address:
        raise ValueError(
            "Enter the customer address before uploading this document."
        )

    if not uploaded_file or not uploaded_file.filename:
        raise ValueError("Please select a document.")

    # PAN uses the new printed-name extraction function.
    if document_type == "pan":

        pan_result = extract_new_customer_pan(uploaded_file)

        if pan_result["overall_status"] != "Extracted":
            return {
                **pan_result,
                "name_verification": {
                    "status": "Manual Review",
                    "score": 0
                },
                "address_verification": {
                    "status": "Not Applicable",
                    "score": None
                }
            }

        extracted_name = pan_result["extracted_name"]

        result = verify_customer_document(
            document_type="pan",
            registered_name=customer_name,
            registered_address=customer_address,
            extracted_text="Name\n" + extracted_name
        )

        return {
            "customer_name": customer_name,
            "document_type": "pan",
            "overall_status": result["overall_status"],
            "extracted_name": extracted_name,
            "name_verification": result["name"],
            "address_verification": {
                "status": "Not Applicable",
                "score": None
            },
            "message": "PAN name extracted. Please review and confirm."
        }

    extension = Path(uploaded_file.filename).suffix.lower()

    if extension not in SUPPORTED_EXTENSIONS:
        raise ValueError(
            "Only JPG, JPEG, PNG, WEBP and PDF files are supported."
        )

    uploaded_file.stream.seek(0, 2)
    file_size = uploaded_file.stream.tell()
    uploaded_file.stream.seek(0)

    maximum = (
        10 * 1024 * 1024
        if extension == ".pdf"
        else 5 * 1024 * 1024
    )

    if file_size == 0 or file_size > maximum:
        raise ValueError("Document file size is invalid.")

    with TemporaryDirectory() as temporary_folder:

        temporary_path = (
            Path(temporary_folder) / f"document{extension}"
        )

        uploaded_file.save(temporary_path)
        uploaded_file.stream.seek(0)

        # Keep Aadhaar OCR unchanged.
        extracted_text = extract_text_from_file(temporary_path)

    if not extracted_text:
        return {
            "document_type": document_type,
            "overall_status": "Manual Review",
            "message": (
                "No readable text was detected. "
                "Please upload a clearer document."
            ),
            "name_verification": {
                "status": "Manual Review",
                "score": 0
            },
            "address_verification": {
                "status": "Manual Review",
                "score": 0
            }
        }

    result = verify_customer_document(
        document_type=document_type,
        registered_name=customer_name,
        registered_address=customer_address,
        extracted_text=extracted_text
    )

    return {
        "customer_name": customer_name,
        "document_type": document_type,
        "overall_status": result["overall_status"],
        "name_verification": result["name"],
        "address_verification": result["address"]
    }
