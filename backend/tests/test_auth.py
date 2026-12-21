from __future__ import annotations

import io
import json
import time
import urllib.error
import urllib.request
from email.message import Message
from types import SimpleNamespace
from typing import Annotated, Any

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from backend import auth
from backend.auth import (
    AuthenticatedUser,
    get_current_user,
    issue_test_token,
    resolve_display_name,
    verify_access_token,
)
from backend.config import Settings


@pytest.fixture(scope="module")
def es256_keypair() -> tuple[ec.EllipticCurvePrivateKey, ec.EllipticCurvePublicKey]:
    private_key = ec.generate_private_key(ec.SECP256R1())
    return private_key, private_key.public_key()


def _make_auth_app() -> FastAPI:
    app = FastAPI()
    app.include_router(auth.router)

    @app.get("/api/protected")
    def protected(
        user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    ) -> dict[str, str]:
        return {"id": user.id, "email": user.email, "display_name": user.display_name}

    return app


def test_resolve_display_name_priority_order() -> None:
    assert (
        resolve_display_name(
            "alex@example.com",
            {"display_name": "  Alex Chen  ", "full_name": "A. C.", "name": "Alex"},
        )
        == "Alex Chen"
    )
    assert (
        resolve_display_name(
            "alex@example.com",
            {"display_name": "   ", "full_name": "Alex Full", "name": "Alex"},
        )
        == "Alex Full"
    )
    assert (
        resolve_display_name(
            "alex@example.com", {"display_name": "", "full_name": "", "name": "Alex N"}
        )
        == "Alex N"
    )
    assert (
        resolve_display_name("alex@example.com", {"name": "   "}) == "alex@example.com"
    )
    assert resolve_display_name("alex@example.com", None) == "alex@example.com"
    long_name = "A" * 260
    assert (
        len(resolve_display_name("alex@example.com", {"display_name": long_name}))
        == 255
    )


def test_test_mode_config_login_and_bearer_verification(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("ACCOUNTABLE_TEST_AUTH", "1")
    monkeypatch.setenv("ACCOUNTABLE_IGNORE_DOTENV", "1")
    client = TestClient(_make_auth_app())

    config = client.get("/api/auth/config")
    assert config.status_code == 200
    assert config.json() == {
        "mode": "test",
        "supabase_url": None,
        "supabase_publishable_key": None,
    }

    assert client.get("/api/protected").status_code == 401
    assert (
        client.get("/api/protected", headers={"Authorization": "Basic abc"}).status_code
        == 401
    )
    assert (
        client.get(
            "/api/protected", headers={"Authorization": "Bearer not-a-jwt"}
        ).status_code
        == 401
    )

    expired_token = issue_test_token("alex@example.com", expires_in_seconds=-10)
    assert (
        client.get(
            "/api/protected", headers={"Authorization": f"Bearer {expired_token}"}
        ).status_code
        == 401
    )

    login = client.post(
        "/api/auth/test-login",
        json={"email": "alex@example.com", "display_name": "Alex Chen"},
    )
    assert login.status_code == 200
    body = login.json()
    assert body["user"]["display_name"] == "Alex Chen"

    ok = client.get(
        "/api/protected",
        headers={"Authorization": f"Bearer {body['access_token']}"},
    )
    assert ok.status_code == 200
    assert ok.json()["display_name"] == "Alex Chen"


def test_supabase_mode_disables_test_login_even_without_env(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("ACCOUNTABLE_TEST_AUTH", raising=False)
    monkeypatch.setenv("ACCOUNTABLE_IGNORE_DOTENV", "1")
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_PUBLISHABLE_KEY", raising=False)
    client = TestClient(_make_auth_app())

    cfg = client.get("/api/auth/config")
    assert cfg.status_code == 200
    assert cfg.json() == {
        "mode": "supabase",
        "supabase_url": None,
        "supabase_publishable_key": None,
    }

    test_login = client.post("/api/auth/test-login", json={"email": "alex@example.com"})
    assert test_login.status_code == 404

    token = issue_test_token("alex@example.com")
    assert (
        client.get(
            "/api/protected", headers={"Authorization": f"Bearer {token}"}
        ).status_code
        == 401
    )


def test_supabase_jwks_asymmetric_verification(
    es256_keypair: tuple[ec.EllipticCurvePrivateKey, ec.EllipticCurvePublicKey],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    private_key, public_key = es256_keypair
    supabase_url = "https://demo-project.supabase.co"
    settings = Settings(
        database_url=None,
        supabase_url=supabase_url,
        supabase_publishable_key="sb_publishable_demo",
        test_auth_enabled=False,
    )

    class FakeJWKClient:
        def get_signing_key_from_jwt(self, _token: str) -> Any:
            return SimpleNamespace(key=public_key)

    monkeypatch.setattr(auth, "_get_jwks_client", lambda _url: FakeJWKClient())

    now = int(time.time())
    valid_token = jwt.encode(
        {
            "sub": "user-123",
            "email": "maya@example.com",
            "user_metadata": {"full_name": "Maya Lin"},
            "iss": f"{supabase_url}/auth/v1",
            "aud": "authenticated",
            "exp": now + 300,
        },
        private_key,
        algorithm="ES256",
    )
    user = verify_access_token(valid_token, settings)
    assert user == AuthenticatedUser(
        id="user-123", email="maya@example.com", display_name="Maya Lin"
    )

    bad_iss = jwt.encode(
        {
            "sub": "user-123",
            "email": "maya@example.com",
            "iss": "https://other.supabase.co/auth/v1",
            "aud": "authenticated",
            "exp": now + 300,
        },
        private_key,
        algorithm="ES256",
    )
    with pytest.raises(auth.HTTPException) as exc_iss:
        verify_access_token(bad_iss, settings)
    assert exc_iss.value.status_code == 401

    bad_aud = jwt.encode(
        {
            "sub": "user-123",
            "email": "maya@example.com",
            "iss": f"{supabase_url}/auth/v1",
            "aud": "wrong-aud",
            "exp": now + 300,
        },
        private_key,
        algorithm="ES256",
    )
    with pytest.raises(auth.HTTPException) as exc_aud:
        verify_access_token(bad_aud, settings)
    assert exc_aud.value.status_code == 401

    expired = jwt.encode(
        {
            "sub": "user-123",
            "email": "maya@example.com",
            "iss": f"{supabase_url}/auth/v1",
            "aud": "authenticated",
            "exp": now - 10,
        },
        private_key,
        algorithm="ES256",
    )
    with pytest.raises(auth.HTTPException) as exc_exp:
        verify_access_token(expired, settings)
    assert exc_exp.value.status_code == 401


def test_supabase_hs256_fallback_via_user_endpoint(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    supabase_url = "https://legacy-project.supabase.co"
    settings = Settings(
        database_url=None,
        supabase_url=supabase_url,
        supabase_publishable_key="sb_publishable_demo",
        test_auth_enabled=False,
    )
    captured: dict[str, Any] = {}

    class FakeResponse(io.BytesIO):
        status = 200

    def fake_urlopen(req: urllib.request.Request, timeout: float = 5) -> FakeResponse:
        captured["url"] = req.full_url
        captured["apikey"] = req.get_header("Apikey")
        captured["auth"] = req.get_header("Authorization")
        captured["timeout"] = timeout
        payload = json.dumps(
            {
                "id": "legacy-42",
                "email": "sam@example.com",
                "user_metadata": {"display_name": "Sam Rivera"},
            }
        ).encode("utf-8")
        return FakeResponse(payload)

    monkeypatch.setattr(urllib.request, "urlopen", fake_urlopen)

    hs_token = jwt.encode(
        {"sub": "legacy-42", "email": "sam@example.com"},
        "ephemeral-unit-test-secret-with-at-least-32-bytes",
        algorithm="HS256",
    )
    user = verify_access_token(hs_token, settings)
    assert user == AuthenticatedUser(
        id="legacy-42", email="sam@example.com", display_name="Sam Rivera"
    )
    assert captured["url"] == f"{supabase_url}/auth/v1/user"
    assert captured["apikey"] == "sb_publishable_demo"
    assert captured["auth"] == f"Bearer {hs_token}"


def test_supabase_auth_outages_return_503_not_401(
    es256_keypair: tuple[ec.EllipticCurvePrivateKey, ec.EllipticCurvePublicKey],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    private_key, _public_key = es256_keypair
    supabase_url = "https://outage-project.supabase.co"
    settings = Settings(
        database_url=None,
        supabase_url=supabase_url,
        supabase_publishable_key="sb_publishable_demo",
        test_auth_enabled=False,
    )

    class FailingJWKClient:
        def get_signing_key_from_jwt(self, _token: str) -> Any:
            raise jwt.PyJWKClientConnectionError("network timeout")

    monkeypatch.setattr(auth, "_get_jwks_client", lambda _url: FailingJWKClient())
    es_token = jwt.encode(
        {
            "sub": "user-123",
            "email": "maya@example.com",
            "iss": f"{supabase_url}/auth/v1",
            "aud": "authenticated",
            "exp": int(time.time()) + 300,
        },
        private_key,
        algorithm="ES256",
    )
    with pytest.raises(auth.HTTPException) as exc_jwks:
        verify_access_token(es_token, settings)
    assert exc_jwks.value.status_code == 503

    hs_token = jwt.encode(
        {"sub": "legacy-42", "email": "sam@example.com"},
        "ephemeral-unit-test-secret-with-at-least-32-bytes",
        algorithm="HS256",
    )

    def raise_502(*_args: Any, **_kwargs: Any) -> Any:
        raise urllib.error.HTTPError(
            f"{supabase_url}/auth/v1/user",
            502,
            "Bad Gateway",
            Message(),
            None,
        )

    monkeypatch.setattr(urllib.request, "urlopen", raise_502)
    with pytest.raises(auth.HTTPException) as exc_502:
        verify_access_token(hs_token, settings)
    assert exc_502.value.status_code == 503

    def raise_url_err(*_args: Any, **_kwargs: Any) -> Any:
        raise urllib.error.URLError("connection refused")

    monkeypatch.setattr(urllib.request, "urlopen", raise_url_err)
    with pytest.raises(auth.HTTPException) as exc_net:
        verify_access_token(hs_token, settings)
    assert exc_net.value.status_code == 503

    def raise_401(*_args: Any, **_kwargs: Any) -> Any:
        raise urllib.error.HTTPError(
            f"{supabase_url}/auth/v1/user",
            401,
            "Unauthorized",
            Message(),
            None,
        )

    monkeypatch.setattr(urllib.request, "urlopen", raise_401)
    with pytest.raises(auth.HTTPException) as exc_401:
        verify_access_token(hs_token, settings)
    assert exc_401.value.status_code == 401
