
from pathlib import Path
import re
import unicodedata
from difflib import SequenceMatcher
import subprocess

import pytesseract
from PIL import Image, ImageEnhance, ImageFilter, ImageOps
from pdf2image import convert_from_path


SUPPORTED_IMAGE_TYPES = {".jpg", ".jpeg", ".png", ".webp"}
SUPPORTED_FILE_TYPES = SUPPORTED_IMAGE_TYPES | {".pdf"}


def preprocess_image(image):
    """Normalize image orientation and improve OCR readability."""
    image = ImageOps.exif_transpose(image)
    image = image.convert("RGB")

    image = ImageEnhance.Contrast(image).enhance(2)
    image = ImageEnhance.Sharpness(image).enhance(2)

    image = image.convert("L")
    image = image.filter(ImageFilter.SHARPEN)

    image = image.resize(
        (image.width * 2, image.height * 2)
    )

    return image


def extract_text_from_file(file_path):
    """Extract text from supported PDFs and images using multiple OCR modes."""
    path = Path(file_path)
    extension = path.suffix.lower()

    if not path.is_file():
        raise FileNotFoundError("Document file not found.")

    if extension not in SUPPORTED_FILE_TYPES:
        raise ValueError("Unsupported document format.")

    images = []

    if extension == ".pdf":
        # First try to read searchable PDF text.
        try:
            result = subprocess.run(
                ["pdftotext", "-layout", str(path), "-"],
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=30,
                check=True
            )
            embedded_text = result.stdout.strip()

            if len(embedded_text) >= 20:
                return embedded_text

        except (subprocess.SubprocessError, FileNotFoundError):
            pass

        # If PDF text is unavailable, use Tesseract OCR.
        try:
            images = convert_from_path(
                str(path),
                dpi=300,
                first_page=1,
                last_page=5
            )
        except Exception:
            return ""

    else:
        try:
            with Image.open(path) as image:
                images = [image.copy()]
        except Exception:
            return ""

    extracted_pages = []

    for image in images:
        page_candidates = []

        # Try all four orientations and two OCR layouts.
        for angle in (0, 90, 180, 270):
            rotated = image.rotate(angle, expand=True)
            processed_image = preprocess_image(rotated)

            for page_mode in (6, 11):
                try:
                    text = pytesseract.image_to_string(
                        processed_image,
                        lang="eng+tam",
                        config=f"--oem 1 --psm {page_mode}"
                    ).strip()

                    if text:
                        useful_chars = sum(
                            char.isalnum() for char in text
                        )

                        useful_words = sum(
                            word.lower() in {
                                "name", "address", "aadhaar",
                                "india", "dob", "father",
                                "permanent", "account"
                            }
                            for word in text.split()
                        )

                        score = useful_chars + (useful_words * 20)

                        page_candidates.append((score, text))

                except Exception:
                    continue

        if page_candidates:
            best_text = max(
                page_candidates,
                key=lambda item: item[0]
            )[1]

            extracted_pages.append(best_text)

    return "\\n".join(extracted_pages).strip()


def normalize_text(value):
    """Normalize English and Tamil text without removing Tamil characters."""
    if not value:
        return ""

    value = unicodedata.normalize("NFKC", str(value)).lower()
    value = re.sub(r"[^\w\s]", " ", value, flags=re.UNICODE)
    value = re.sub(r"\s+", " ", value)

    return value.strip()


def extract_name_field(extracted_text, registered_name=None):
    """Extract a person's name from noisy Aadhaar OCR text."""
    text = (extracted_text or "").replace("\\n", "\n")

    lines = [
        line.strip()
        for line in text.splitlines()
        if line.strip()
    ]

    excluded = {
        "government", "india", "unique", "identification",
        "authority", "aadhaar", "identity", "proof",
        "male", "female", "address", "dob", "date",
        "birth", "name", "father", "mother"
    }

    registered = (
        normalize_text(registered_name)
        if registered_name else ""
    )

    # Prefer a name matching the registered name when supplied.
    for line in lines[:15]:
        if re.search(
            r"\b(?:dob|date\s+of\s+birth|gender|address|aadhaar)\b",
            line,
            re.IGNORECASE
        ):
            continue

        for segment in line.split("|"):
            words = re.findall(
                r"[A-Za-z][A-Za-z'.-]*",
                segment
            )

            for index in range(len(words)):
                for count in range(
                    2,
                    min(5, len(words) - index) + 1
                ):
                    candidate_words = words[index:index + count]
                    candidate = " ".join(candidate_words)
                    normalized = normalize_text(candidate)

                    if any(
                        word in excluded
                        for word in normalized.split()
                    ):
                        continue

                    if registered and normalized == registered:
                        return candidate

                    if (
                        not registered
                        and candidate_words[0][0].isupper()
                        and len(candidate_words[0]) >= 2
                        and all(
                            word[0].isupper() or len(word) == 1
                            for word in candidate_words[1:]
                        )
                    ):
                        return candidate

    return None


def compare_extracted_name(registered_name, extracted_text):
    """Compare the registered name with the extracted document name."""
    extracted_name = extract_name_field(
        extracted_text,
        registered_name
    )

    if not extracted_name:
        return {"status": "Manual Review", "score": 0}

    registered = normalize_text(registered_name)
    detected = normalize_text(extracted_name)

    if not registered or not detected:
        return {"status": "Manual Review", "score": 0}

    if registered == detected:
        return {"status": "Match", "score": 100}

    return {"status": "Mismatch", "score": 0}


def extract_address_field(extracted_text):
    """Extract Aadhaar address from mixed Tamil and English OCR."""
    text = (extracted_text or "").replace("\\n", "\n")
    lines = text.splitlines()

    # Find the English S/O or C/O address block.
    start_index = next(
        (
            i for i, line in enumerate(lines)
            if re.search(
                r"\b(?:S/O|5/O|5/0|S/0|C/O|D/O|W/O)\s*:?",
                line,
                re.I
            )
        ),
        None
    )

    if start_index is None:
        return None

    # Include house number from the preceding OCR line.
    prefix = lines[start_index - 1] if start_index > 0 else ""
    block = " ".join(lines[start_index:start_index + 5])

    # Remove Aadhaar disclaimer.
    block = re.split(
        r"aadhaar\s+is\s+proof|proof\s+of\s+identity|citizenship",
        block,
        flags=re.IGNORECASE
    )[0]

    # Preserve the PIN code if it appears on the next OCR line.
    pin = None

    for line in lines[start_index:start_index + 6]:
        match = re.search(r"(?<!\d)\d{6}(?!\d)", line)

        if match:
            pin = match.group()
            break

    # Extract house number from the preceding line.
    house = re.search(
        r"\b\d{1,4}\s*,\s*\d+/\d+\b",
        prefix
    )

    house_number = house.group() if house else ""

    # Remove Tamil characters and OCR noise.
    block = re.sub(r"[\u0B80-\u0BFF]", " ", block)
    block = re.sub(r"[^A-Za-z0-9,./# -]", " ", block)

    # Keep meaningful address components.
    block = re.sub(
        r"\b(?:FT|WW|PEERLESS|Rots)\b",
        " ",
        block,
        flags=re.I
    )

    block = re.sub(r"\s+", " ", block).strip(" ,.-")

    # Restore house number and PIN code.
    if house_number and house_number not in block:
        block = f"{house_number}, {block}"

    if pin and pin not in block:
        block = f"{block}, Tamil Nadu - {pin}"

    return block if len(block) >= 15 else None


def compare_extracted_address(registered_address, extracted_text):
    """Compare address tokens while allowing harmless formatting differences."""
    extracted_address = extract_address_field(extracted_text)

    if not extracted_address:
        return {"status": "Manual Review", "score": 0}

    # Parent/care-of details printed before an address are not
    # part of the customer's registered street address.
    parent_prefix = re.compile(
        r"^\s*(?:s\s*/\s*o|c\s*/\s*o|d\s*/\s*o|w\s*/\s*o)"
        r"\s*[:.-]?\s*[^,]+,?\s*",
        re.IGNORECASE
    )

    registered_address = parent_prefix.sub(
        "",
        str(registered_address or "")
    )

    extracted_address = parent_prefix.sub(
        "",
        str(extracted_address or "")
    )

    registered = normalize_text(registered_address)
    detected = normalize_text(extracted_address)

    if not registered or not detected:
        return {"status": "Manual Review", "score": 0}

    if registered == detected:
        return {"status": "Match", "score": 100}

    ignored = {"c", "o", "po", "dist", "district"}

    registered_tokens = {
        word for word in registered.split()
        if word not in ignored
    }

    detected_tokens = {
        word for word in detected.split()
        if word not in ignored
    }

    if not registered_tokens or not detected_tokens:
        return {"status": "Manual Review", "score": 0}

    # A conflicting six-digit PIN code must never be accepted.
    registered_pin = re.search(r"\b\d{6}\b", registered)
    detected_pin = re.search(r"\b\d{6}\b", detected)

    if registered_pin and detected_pin:
        if registered_pin.group() != detected_pin.group():
            return {"status": "Mismatch", "score": 0}

    elif registered_pin and not detected_pin:
        return {"status": "Manual Review", "score": 0}

    common = registered_tokens & detected_tokens

    precision = len(common) / len(detected_tokens)
    recall = len(common) / len(registered_tokens)

    if precision + recall == 0:
        score = 0
    else:
        score = round(
            2 * precision * recall / (precision + recall) * 100
        )

    if score >= 85:
        status = "Match"
    elif score >= 65:
        status = "Manual Review"
    else:
        status = "Mismatch"

    return {"status": status, "score": score}


def compare_text(registered_value, extracted_text):
    """Require an exact, complete sequence of registered words in OCR text."""
    registered = normalize_text(registered_value)
    extracted = normalize_text(extracted_text)

    if not registered or not extracted:
        return {"status": "Manual Review", "score": 0}

    registered_words = registered.split()
    extracted_words = extracted.split()

    # Match complete words in the correct order, not partial substrings.
    matched = any(
        extracted_words[index:index + len(registered_words)]
        == registered_words
        for index in range(
            len(extracted_words) - len(registered_words) + 1
        )
    )

    if matched:
        return {"status": "Match", "score": 100}

    matched_words = set(registered_words) & set(extracted_words)
    score = round(
        len(matched_words) / len(registered_words) * 100
    )

    return {
        "status": "Mismatch" if matched_words else "Manual Review",
        "score": score
    }


def detect_document_type(extracted_text):
    """Identify Aadhaar, PAN, or Bank Passbook using document evidence."""

    text = normalize_text(extracted_text)

    if not text:
        return None

    # Aadhaar document identifiers
    aadhaar_keywords = [
        "aadhaar",
        "uidai",
        "unique identification authority of india",
        "आधार",
    ]

    # PAN document identifiers
    pan_keywords = [
        "permanent account number",
        "income tax department",
        "आयकर विभाग",
    ]

    # Strong Bank Passbook identifiers
    passbook_keywords = [
        "bank passbook",
        "passbook",
        "account passbook",
        "account pass book",
    ]

    # Additional Bank Passbook clues
    bank_clues = [
        "ifsc",
        "micr",
        "savings account",
        "account number",
        "customer id",
        "branch",
        "withdrawal",
        "deposit",
        "account holder",
        "available balance",
    ]

    # Check Aadhaar
    if any(
        normalize_text(keyword) in text
        for keyword in aadhaar_keywords
    ):
        return "aadhaar"

    # Check PAN
    if any(
        normalize_text(keyword) in text
        for keyword in pan_keywords
    ):
        return "pan"

    # Check Bank Passbook identifiers
    if any(
        normalize_text(keyword) in text
        for keyword in passbook_keywords
    ):
        return "bank_passbook"

    # Check multiple banking clues
    matched_bank_clues = sum(
        1
        for keyword in bank_clues
        if normalize_text(keyword) in text
    )

    if matched_bank_clues >= 2:
        return "bank_passbook"

    return None


def verify_customer_document(
    document_type,
    registered_name,
    registered_address,
    extracted_text
):
    """Verify document type and compare registered customer details."""

    document_type = str(document_type or "").strip().lower()

    detected_type = detect_document_type(extracted_text)

    if detected_type is None:
        return {
            "overall_status": "Manual Review",
            "document_type": {
                "status": "Manual Review",
                "detected": None
            },
            "name": {"status": "Manual Review", "score": 0},
            "address": {
                "status": "Not Applicable" if document_type == "pan" else "Manual Review",
                "score": None if document_type == "pan" else 0
            }
        }

    if detected_type != document_type:
        return {
            "overall_status": "Mismatch",
            "document_type": {
                "status": "Mismatch",
                "detected": detected_type
            },
            "name": {"status": "Mismatch", "score": 0},
            "address": {
                "status": "Not Applicable" if document_type == "pan" else "Mismatch",
                "score": None if document_type == "pan" else 0
            }
        }

    name_result = compare_extracted_name(
        registered_name,
        extracted_text
    )

    if document_type == "pan":
        address_result = {
            "status": "Not Applicable",
            "score": None
        }
    else:
        address_result = compare_extracted_address(
            registered_address,
            extracted_text
        )

    results = [name_result["status"]]

    if address_result["status"] != "Not Applicable":
        results.append(address_result["status"])

    if "Mismatch" in results:
        overall_status = "Mismatch"
    elif "Manual Review" in results:
        overall_status = "Manual Review"
    else:
        overall_status = "Match"

    return {
        "overall_status": overall_status,
        "document_type": {
            "status": "Match",
            "detected": detected_type
        },
        "name": name_result,
        "address": address_result
    }

