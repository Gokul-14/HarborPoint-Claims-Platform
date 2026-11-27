import io
from types import SimpleNamespace

import pytest
from werkzeug.datastructures import FileStorage

from app.services import customer_ocr_service as ocr


class FakeQuery:
    def __init__(self, result):
        self.result = result

    def filter_by(self, **kwargs):
        return self

    def first(self):
        return self.result


def make_customer():
    return SimpleNamespace(
        customer_id=101,
        customer_name="GOKUL R",
        address="Chennai, Tamil Nadu"
    )


def make_upload(filename="aadhaar.pdf", content=b"fake document"):
    return FileStorage(
        stream=io.BytesIO(content),
        filename=filename
    )


def mock_customer(monkeypatch, customer):
    monkeypatch.setattr(
        ocr,
        "Customer",
        SimpleNamespace(query=FakeQuery(customer))
    )


def mock_document(monkeypatch, document):
    monkeypatch.setattr(
        ocr,
        "CustomerDocument",
        SimpleNamespace(query=FakeQuery(document))
    )


def mock_verification(monkeypatch):
    monkeypatch.setattr(
        ocr,
        "verify_customer_document",
        lambda **kwargs: {
            "overall_status": "Verified",
            "name": {"status": "Match"},
            "address": {"status": "Match"}
        }
    )




def test_verify_customer_file_success(monkeypatch):
    customer = make_customer()
    mock_customer(monkeypatch, customer)
    mock_verification(monkeypatch)

    monkeypatch.setattr(
        ocr, "extract_text_from_file",
        lambda path: "Aadhaar document text"
    )

    result = ocr.verify_customer_file(
        101, "aadhaar", make_upload()
    )

    assert result["overall_status"] == "Verified"
    assert result["customer_name"] == "GOKUL R"
    assert result["document_type"] == "aadhaar"


def test_verify_customer_file_unsupported_type(monkeypatch):
    with pytest.raises(ValueError, match="Unsupported"):
        ocr.verify_customer_file(
            101, "driving_license", make_upload()
        )


def test_verify_customer_file_customer_missing(monkeypatch):
    mock_customer(monkeypatch, None)

    with pytest.raises(LookupError, match="Customer not found"):
        ocr.verify_customer_file(
            101, "aadhaar", make_upload()
        )


def test_verify_customer_file_empty_upload(monkeypatch):
    mock_customer(monkeypatch, make_customer())

    with pytest.raises(ValueError, match="Please select"):
        ocr.verify_customer_file(
            101, "aadhaar", None
        )


def test_verify_customer_file_no_readable_text(monkeypatch):
    mock_customer(monkeypatch, make_customer())

    monkeypatch.setattr(
        ocr, "extract_text_from_file",
        lambda path: ""
    )

    result = ocr.verify_customer_file(
        101, "aadhaar", make_upload()
    )

    assert result["overall_status"] == "Manual Review"




def prepare_stored_document(monkeypatch, tmp_path):
    customer = make_customer()

    document = SimpleNamespace(
        stored_filename="aadhaar.pdf"
    )

    customer_folder = tmp_path / "customers" / "101"
    customer_folder.mkdir(parents=True)

    (customer_folder / "aadhaar.pdf").write_bytes(b"fake document")

    monkeypatch.setattr(ocr, "UPLOAD_ROOT", tmp_path)
    mock_customer(monkeypatch, customer)
    mock_document(monkeypatch, document)

    return customer_folder


def test_verify_stored_document_success(monkeypatch, tmp_path):
    prepare_stored_document(monkeypatch, tmp_path)
    mock_verification(monkeypatch)

    monkeypatch.setattr(
        ocr, "extract_text_from_file",
        lambda path: "Aadhaar document text"
    )

    result = ocr.verify_uploaded_customer_document(
        101, "aadhaar"
    )

    assert result["overall_status"] == "Verified"
    assert result["customer_name"] == "GOKUL R"


def test_stored_document_not_found(monkeypatch):
    mock_customer(monkeypatch, make_customer())
    mock_document(monkeypatch, None)

    with pytest.raises(
        LookupError, match="Uploaded customer document not found"
    ):
        ocr.verify_uploaded_customer_document(101, "aadhaar")


def test_stored_document_unsafe_path(monkeypatch, tmp_path):
    mock_customer(monkeypatch, make_customer())

    document = SimpleNamespace(
        stored_filename="../outside.pdf"
    )
    mock_document(monkeypatch, document)

    customer_folder = tmp_path / "customers" / "101"
    customer_folder.mkdir(parents=True)

    monkeypatch.setattr(ocr, "UPLOAD_ROOT", tmp_path)

    with pytest.raises(ValueError, match="Invalid document storage path"):
        ocr.verify_uploaded_customer_document(101, "aadhaar")


def test_stored_document_file_missing(monkeypatch, tmp_path):
    mock_customer(monkeypatch, make_customer())

    document = SimpleNamespace(
        stored_filename="missing.pdf"
    )
    mock_document(monkeypatch, document)

    customer_folder = tmp_path / "customers" / "101"
    customer_folder.mkdir(parents=True)

    monkeypatch.setattr(ocr, "UPLOAD_ROOT", tmp_path)

    with pytest.raises(FileNotFoundError, match="Stored customer document"):
        ocr.verify_uploaded_customer_document(101, "aadhaar")


def test_stored_document_no_readable_text(monkeypatch, tmp_path):
    prepare_stored_document(monkeypatch, tmp_path)

    monkeypatch.setattr(
        ocr, "extract_text_from_file",
        lambda path: ""
    )

    result = ocr.verify_uploaded_customer_document(
        101, "aadhaar"
    )

    assert result["overall_status"] == "Manual Review"
