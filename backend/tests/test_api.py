
import pytest

from app import create_app


@pytest.fixture
def client(monkeypatch):
    # Prevent production database connections during these tests.
    monkeypatch.setenv(
        "DATABASE_URL",
        "sqlite:///:memory:"
    )
    monkeypatch.setenv(
        "JWT_SECRET_KEY",
        "test-only-secret-key"
    )

    app = create_app()
    app.config.update(
        TESTING=True,
        JWT_SECRET_KEY="test-only-secret-key"
    )

    with app.test_client() as test_client:
        yield test_client


def test_root_endpoint(client):
    response = client.get("/")

    assert response.status_code == 200
    assert response.get_json()["message"] == (
        "HarborPoint Claims Operations Hub API is running"
    )




def test_health_endpoint(client):
    response = client.get("/health")

    assert response.status_code == 200
    assert response.get_json() == {
        "status": "healthy"
    }



def test_login_missing_credentials(client):
    response = client.post(
        "/api/auth/login",
        json={}
    )

    assert response.status_code == 400
    assert "Username and password are required" in (
        response.get_json()["error"]
    )



def test_login_missing_password(client):
    response = client.post(
        "/api/auth/login",
        json={"username": "testuser"}
    )

    assert response.status_code == 400



def test_login_missing_username(client):
    response = client.post(
        "/api/auth/login",
        json={"password": "testpassword"}
    )

    assert response.status_code == 400



def test_auth_me_without_token(client):
    response = client.get("/api/auth/me")

    assert response.status_code == 401



def test_logout_without_token(client):
    response = client.post("/api/auth/logout")

    assert response.status_code == 401

