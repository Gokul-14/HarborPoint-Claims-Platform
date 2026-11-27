import io
import pytest
from werkzeug.datastructures import FileStorage

from app.services import customer_ocr_service as ocr


def make_upload(content=b"fake pdf content", filename="aadhaar.pdf"):
    return FileStorage(
        stream=io.BytesIO(content),
        filename=filename
    )


def test_aadhaar_success(monkeypatch):
    upload = make_upload()

    monkeypatch.setattr(
        ocr, "extract_text_from_file",
        lambda path: "Aadhaar document sample"
    )
    monkeypatch.setattr(
        ocr, "detect_document_type",
        lambda text: "aadhaar"
    )
    monkeypatch.setattr(
        ocr, "extract_name_field",
        lambda text: "GOKUL R"
    )
    monkeypatch.setattr(
        ocr, "extract_address_field",
        lambda text: "Chennai, Tamil Nadu"
    )

    result = ocr.extract_new_customer_aadhaar(upload)

    assert result["overall_status"] == "Extracted"
    assert result["extracted_name"] == "GOKUL R"
    assert result["extracted_address"] == "Chennai, Tamil Nadu"


def test_aadhaar_empty_file():
    upload = make_upload(content=b"")

    with pytest.raises(ValueError, match="file size is invalid"):
        ocr.extract_new_customer_aadhaar(upload)


def test_aadhaar_unsupported_file():
    upload = make_upload(filename="document.txt")

    with pytest.raises(ValueError, match="Only JPG"):
        ocr.extract_new_customer_aadhaar(upload)


def test_aadhaar_no_readable_text(monkeypatch):
    upload = make_upload()

    monkeypatch.setattr(
        ocr, "extract_text_from_file",
        lambda path: ""
    )

    result = ocr.extract_new_customer_aadhaar(upload)

    assert result["overall_status"] == "Manual Review"
    assert result["extracted_name"] is None
    assert result["extracted_address"] is None


def test_wrong_document_type(monkeypatch):
    upload = make_upload()

    monkeypatch.setattr(
        ocr, "extract_text_from_file",
        lambda path: "PAN document sample"
    )
    monkeypatch.setattr(
        ocr, "detect_document_type",
        lambda text: "pan"
    )

    result = ocr.extract_new_customer_aadhaar(upload)

    assert result["overall_status"] == "Mismatch"
    assert result["document_type"] == "pan"


def test_aadhaar_missing_name_or_address(monkeypatch):
    upload = make_upload()

    monkeypatch.setattr(
        ocr, "extract_text_from_file",
        lambda path: "Aadhaar document sample"
    )
    monkeypatch.setattr(
        ocr, "detect_document_type",
        lambda text: "aadhaar"
    )
    monkeypatch.setattr(
        ocr, "extract_name_field",
        lambda text: None
    )
    monkeypatch.setattr(
        ocr, "extract_address_field",
        lambda text: "Chennai, Tamil Nadu"
    )

    result = ocr.extract_new_customer_aadhaar(upload)

    assert result["overall_status"] == "Manual Review"
    assert result["extracted_name"] is None
