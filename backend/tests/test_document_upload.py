
import io
import json
from types import SimpleNamespace

import pytest
from flask import Flask

from app.routes import policies as route

class FakeCustomer:
    def __init__(self, **kwargs):
        self.customer_id = None
        self.__dict__.update(kwargs)


class FakePolicy:
    def __init__(self, **kwargs):
        self.policy_id = None
        self.__dict__.update(kwargs)


class FakeCustomerDocument:
    def __init__(self, **kwargs):
        self.__dict__.update(kwargs)


class FakePolicyAttachment:
    def __init__(self, **kwargs):
        self.__dict__.update(kwargs)


class FakeQuery:
    def __init__(self, documents=None):
        self.documents = documents if documents is not None else {}
        self.filters = {}

    def filter_by(self, **kwargs):
        self.filters = kwargs
        return self

    def first(self):
        return self.documents.get(
            self.filters.get("document_type")
        )


class FakeSession:
    def __init__(self, existing_customer=None):
        self.existing_customer = existing_customer
        self.added = []
        self.next_customer_id = 101
        self.next_policy_id = 501
        self.committed = False
        self.rolled_back = False

    def get(self, model, customer_id):
        return self.existing_customer

    def add(self, obj):
        self.added.append(obj)

    def flush(self):
        for obj in self.added:
            if isinstance(obj, FakeCustomer) and obj.customer_id is None:
                obj.customer_id = self.next_customer_id

            if isinstance(obj, FakePolicy) and obj.policy_id is None:
                obj.policy_id = self.next_policy_id

    def commit(self):
        self.committed = True

    def rollback(self):
        self.rolled_back = True



@pytest.fixture
def setup_route(monkeypatch, tmp_path):
    existing_customer = FakeCustomer(
        customer_id=101,
        customer_code="CUST-0101",
        customer_name="GOKUL R",
        address="Chennai"
    )

    session = FakeSession(existing_customer)

    existing_aadhaar = FakeCustomerDocument(
        customer_id=101,
        document_type="aadhaar",
        original_filename="old_aadhaar.pdf",
        stored_filename="old_aadhaar_stored.pdf",
        mime_type="application/pdf"
    )

    document_query = FakeQuery({})

    monkeypatch.setattr(
        route,
        "db",
        SimpleNamespace(session=session)
    )

    monkeypatch.setattr(route, "Customer", FakeCustomer)
    monkeypatch.setattr(route, "Policy", FakePolicy)
    monkeypatch.setattr(route, "CustomerDocument", FakeCustomerDocument)

    monkeypatch.setattr(
        FakeCustomerDocument,
        "query",
        document_query,
        raising=False
    )

    monkeypatch.setattr(
        route,
        "PolicyAttachment",
        FakePolicyAttachment
    )

    monkeypatch.setattr(
        route,
        "verify_customer_file",
        lambda customer_id, document_type, uploaded: {
            "overall_status": "Match",
            "name_verification": {
                "status": "Match",
                "score": 100
            },
            "address_verification": {
                "status": "Match",
                "score": 100
            }
        }
    )

    monkeypatch.setattr(
        route,
        "create_client_credentials",
        lambda customer: {
            "username": "demo",
            "password": "demo"
        }
    )

    monkeypatch.setattr(
        route,
        "generate_policy_number",
        lambda: "POL-0001"
    )

    
    fake_route_file = (
        tmp_path / "backend" / "app" / "routes" / "policies.py"
    )

    monkeypatch.setattr(
        route,
        "__file__",
        str(fake_route_file)
    )

    return SimpleNamespace(
        session=session,
        customer=existing_customer,
        existing_aadhaar=existing_aadhaar,
        document_query=document_query,
        upload_root=tmp_path / "backend" / "uploads"
    )



def make_policy():
    return {
        "policy_type": "Health",
        "coverage_amount": 500000,
        "start_date": "2026-01-01",
        "end_date": "2027-01-01",
        "policy_details": {
            "marital_status": "Unmarried",
            "marital_gender": "Male",
            "person_name": "GOKUL R",
            "relationship": "Self"
        }
    }


def make_file(filename, content=b"test document"):
    return (io.BytesIO(content), filename)


def make_request(customer_mode="new", customer_id=None, files=None):
    data = {
        "customer_mode": customer_mode,
        "policies": json.dumps([make_policy()]),
    }

    if customer_mode == "new":
        data["customer"] = json.dumps({
            "customer_name": "GOKUL R",
            "address": "Chennai",
            "email": "gokul@example.com",
            "phone": "9876543210"
        })
    else:
        data["customer_id"] = str(customer_id or 101)

    data.update(files or {})

    app = Flask(__name__)

    with app.test_request_context(
        "/api/policies/bulk",
        method="POST",
        data=data,
        content_type="multipart/form-data"
    ):
        # Bypass only JWT authentication for these route tests.
        response, status = route.create_bulk_policies.__wrapped__()

        return response.get_json(), status


def required_policy_files():
    return {
        "policy_0_marital_aadhaar": make_file("marital_aadhaar.pdf")
    }


def new_customer_files():
    files = required_policy_files()

    files.update({
        "customer_aadhaar": make_file("aadhaar.pdf"),
        "customer_pan": make_file("pan.pdf")
    })

    return files



def test_new_customer_uploads_aadhaar_and_pan(setup_route):
    files = new_customer_files()

    result, status = make_request(
        customer_mode="new",
        files=files
    )

    assert status == 201
    assert result["message"] == (
        "Customer and policies saved successfully."
    )

    saved_documents = [
        obj for obj in setup_route.session.added
        if isinstance(obj, FakeCustomerDocument)
    ]

    assert {doc.document_type for doc in saved_documents} == {
        "aadhaar",
        "pan"
    }

    assert setup_route.session.committed is True


def test_new_customer_missing_aadhaar(setup_route):
    files = {
        "customer_pan": make_file("pan.pdf"),
        **required_policy_files()
    }

    result, status = make_request(
        customer_mode="new",
        files=files
    )

    assert status == 400
    assert "customer_aadhaar" in result["error"]
    assert setup_route.session.committed is False



def test_new_customer_missing_pan(setup_route):
    files = {
        "customer_aadhaar": make_file("aadhaar.pdf"),
        **required_policy_files()
    }

    result, status = make_request(
        customer_mode="new",
        files=files
    )

    assert status == 400
    assert "customer_pan" in result["error"]
    assert setup_route.session.committed is False



def test_existing_customer_replaces_only_selected_document(
    setup_route
):
    
    setup_route.document_query.documents["aadhaar"] = (
        setup_route.existing_aadhaar
    )

    files = {
        "customer_pan": make_file("new_pan.pdf"),
        **required_policy_files()
    }

    result, status = make_request(
        customer_mode="existing",
        customer_id=101,
        files=files
    )

    assert status == 201

    saved_documents = [
        obj for obj in setup_route.session.added
        if isinstance(obj, FakeCustomerDocument)
    ]

    assert len(saved_documents) == 1
    assert saved_documents[0].document_type == "pan"

    # Existing Aadhaar remains unchanged.
    assert setup_route.existing_aadhaar.original_filename == (
        "old_aadhaar.pdf"
    )

    assert setup_route.existing_aadhaar.stored_filename == (
        "old_aadhaar_stored.pdf"
    )

    assert setup_route.session.committed is True



def test_document_upload_rejects_unsupported_extension(setup_route):
    files = {
        "customer_aadhaar": make_file("aadhaar.txt"),
        "customer_pan": make_file("pan.pdf"),
        **required_policy_files()
    }

    result, status = make_request(
        customer_mode="new",
        files=files
    )

    assert status == 400
    assert "Unsupported file type" in result["error"]



def test_document_upload_rejects_empty_file(setup_route):
    files = {
        "customer_aadhaar": make_file("aadhaar.pdf", b""),
        "customer_pan": make_file("pan.pdf"),
        **required_policy_files()
    }

    result, status = make_request(
        customer_mode="new",
        files=files
    )

    assert status == 400
    assert "File size is invalid" in result["error"]


@pytest.mark.parametrize(
    "verification_status",
    ["Mismatch", "Manual Review"]
)
def test_document_verification_failure_blocks_upload(
    setup_route,
    monkeypatch,
    verification_status
):
    def mock_verification(customer_id, document_type, uploaded):
        if verification_status == "Mismatch":
            return {
                "overall_status": "Mismatch",
                "name_verification": {
                    "status": "Mismatch",
                    "score": 20
                },
                "address_verification": {
                    "status": "Match",
                    "score": 100
                }
            }

        return {
            "overall_status": "Manual Review",
            "name_verification": {
                "status": "Manual Review",
                "score": 0
            },
            "address_verification": {
                "status": "Manual Review",
                "score": 0
            }
        }

    monkeypatch.setattr(
        route,
        "verify_customer_file",
        mock_verification
    )

    result, status = make_request(
        customer_mode="new",
        files=new_customer_files()
    )

    assert status == 400

    if verification_status == "Mismatch":
        assert result["verification_status"] == "Mismatch"
    else:
        assert "Manual Review" in result["error"]

    assert setup_route.session.committed is False
    assert setup_route.session.rolled_back is True
