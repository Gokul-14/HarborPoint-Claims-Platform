
import io

import pytest
from werkzeug.datastructures import FileStorage

from app.services import customer_ocr_service as ocr


def make_upload(filename="aadhaar.pdf", content=b"fake document"):
    return FileStorage(
        stream=io.BytesIO(content),
        filename=filename
    )


def mock_verification(monkeypatch):
    monkeypatch.setattr(
        ocr,
        "verify_customer_document",
        lambda **kwargs: {
            "overall_status": "Verified",
            "name": {"status": "Match", "score": 100},
            "address": {"status": "Match", "score": 100}
        }
    )


def test_new_customer_missing_name():
    with pytest.raises(ValueError, match="customer name"):
        ocr.verify_new_customer_file(
            "", "Chennai", "aadhaar", make_upload()
        )


def test_new_customer_aadhaar_missing_address():
    with pytest.raises(ValueError, match="customer address"):
        ocr.verify_new_customer_file(
            "GOKUL R", "", "aadhaar", make_upload()
        )


def test_new_customer_unsupported_document_type():
    with pytest.raises(ValueError, match="Unsupported"):
        ocr.verify_new_customer_file(
            "GOKUL R", "Chennai",
            "driving_license", make_upload()
        )


def test_new_customer_missing_upload():
    with pytest.raises(ValueError, match="Please select"):
        ocr.verify_new_customer_file(
            "GOKUL R", "Chennai", "aadhaar", None
        )



def test_new_customer_aadhaar_success(monkeypatch):
    mock_verification(monkeypatch)

    monkeypatch.setattr(
        ocr,
        "extract_text_from_file",
        lambda path: "Aadhaar document text"
    )

    result = ocr.verify_new_customer_file(
        " GOKUL R ",
        " Chennai, Tamil Nadu ",
        "aadhaar",
        make_upload()
    )

    assert result["customer_name"] == "GOKUL R"
    assert result["document_type"] == "aadhaar"
    assert result["overall_status"] == "Verified"
    assert result["name_verification"]["status"] == "Match"
    assert result["address_verification"]["status"] == "Match"


def test_new_customer_aadhaar_manual_review(monkeypatch):
    monkeypatch.setattr(
        ocr,
        "extract_text_from_file",
        lambda path: ""
    )

    result = ocr.verify_new_customer_file(
        "GOKUL R",
        "Chennai",
        "aadhaar",
        make_upload()
    )

    assert result["overall_status"] == "Manual Review"
    assert result["name_verification"]["status"] == "Manual Review"
    assert result["address_verification"]["status"] == "Manual Review"



def test_new_customer_pan_success(monkeypatch):
    mock_verification(monkeypatch)

    monkeypatch.setattr(
        ocr,
        "extract_new_customer_pan",
        lambda uploaded_file: {
            "document_type": "pan",
            "overall_status": "Extracted",
            "extracted_name": "GOKUL R",
            "message": "PAN name extracted."
        }
    )

    result = ocr.verify_new_customer_file(
        "GOKUL R",
        "",
        "pan",
        make_upload("pan.png")
    )

    assert result["customer_name"] == "GOKUL R"
    assert result["document_type"] == "pan"
    assert result["overall_status"] == "Verified"
    assert result["extracted_name"] == "GOKUL R"
    assert result["name_verification"]["status"] == "Match"
    assert result["address_verification"]["status"] == "Not Applicable"


def test_new_customer_pan_manual_review(monkeypatch):
    monkeypatch.setattr(
        ocr,
        "extract_new_customer_pan",
        lambda uploaded_file: {
            "document_type": "pan",
            "overall_status": "Manual Review",
            "extracted_name": None,
            "message": "PAN name could not be extracted."
        }
    )

    result = ocr.verify_new_customer_file(
        "GOKUL R",
        "",
        "pan",
        make_upload("pan.png")
    )

    assert result["overall_status"] == "Manual Review"
    assert result["extracted_name"] is None
    assert result["name_verification"]["status"] == "Manual Review"
    assert result["address_verification"]["status"] == "Not Applicable"




def test_new_customer_unsupported_file_extension():
    with pytest.raises(ValueError, match="Only JPG"):
        ocr.verify_new_customer_file(
            "GOKUL R",
            "Chennai",
            "aadhaar",
            make_upload("document.txt")
        )


def test_new_customer_empty_file():
    with pytest.raises(ValueError, match="file size is invalid"):
        ocr.verify_new_customer_file(
            "GOKUL R",
            "Chennai",
            "aadhaar",
            make_upload("aadhaar.pdf", b"")
        )


def test_new_customer_pan_does_not_require_address(monkeypatch):
    mock_verification(monkeypatch)

    monkeypatch.setattr(
        ocr,
        "extract_new_customer_pan",
        lambda uploaded_file: {
            "document_type": "pan",
            "overall_status": "Extracted",
            "extracted_name": "GOKUL R",
            "message": "PAN name extracted."
        }
    )

    result = ocr.verify_new_customer_file(
        "GOKUL R",
        "",
        "pan",
        make_upload("pan.pdf")
    )

    assert result["document_type"] == "pan"
    assert result["overall_status"] == "Verified"
