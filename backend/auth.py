from __future__ import annotations

import json
import secrets
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from typing import Annotated, Any

import jwt
from fastapi import APIRouter, Depends, HTTPException, Request, status
from jwt import PyJWKClient, PyJWTError
from pydantic import BaseModel, field_validator

from backend.config import Settings, get_settings

TEST_JWT_ISSUER = "accountable-test"
TEST_JWT_AUDIENCE = "authenticated"
SUPABASE_JWT_AUDIENCE = "authenticated"
MAX_ATTRIBUTION_LENGTH = 255
ASYMMETRIC_ALGORITHMS = frozenset(
    {"ES256", "ES384", "ES512", "RS256", "RS384", "RS512", "EdDSA"}
)

_TEST_JWT_SECRET = secrets.token_urlsafe(32)
_JWKS_CLIENTS: dict[str, PyJWKClient] = {}

router = APIRouter(prefix="/api/auth", tags=["auth"])


@dataclass(frozen=True)
class AuthenticatedUser:
    id: str
    email: str
    display_name: str


def resolve_display_name(email: str, user_metadata: dict[str, Any] | None) -> str:
    """Resolve user label (<=255 chars): display_name -> full_name -> name -> email."""
    if isinstance(user_metadata, dict):
        for key in ("display_name", "full_name", "name"):
            raw = user_metadata.get(key)
            if isinstance(raw, str) and raw.strip():
                return raw.strip()[:MAX_ATTRIBUTION_LENGTH]
    return email.strip()[:MAX_ATTRIBUTION_LENGTH]


def _unauthorized(detail: str = "Authentication required") -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


def _auth_service_unavailable(
    detail: str = "Authentication service is temporarily unavailable",
) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail=detail,
    )


def _extract_bearer_token(authorization: str | None) -> str:
    if not authorization:
        raise _unauthorized("Missing authorization header")
    parts = authorization.strip().split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer" or not parts[1].strip():
        raise _unauthorized("Invalid authorization header")
    return parts[1].strip()


def issue_test_token(
    email: str,
    display_name: str | None = None,
    *,
    user_id: str | None = None,
    expires_in_seconds: int = 3600,
) -> str:
    """Mint an ephemeral HS256 token for offline test-auth mode."""
    normalized_email = email.strip().lower()
    now = int(time.time())
    metadata: dict[str, Any] = {}
    if display_name and display_name.strip():
        metadata["display_name"] = display_name.strip()
    payload: dict[str, Any] = {
        "sub": user_id or f"test-{normalized_email}",
        "email": normalized_email,
        "user_metadata": metadata,
        "iss": TEST_JWT_ISSUER,
        "aud": TEST_JWT_AUDIENCE,
        "iat": now,
        "exp": now + expires_in_seconds,
    }
    return str(jwt.encode(payload, _TEST_JWT_SECRET, algorithm="HS256"))


def _user_from_claims(payload: dict[str, Any]) -> AuthenticatedUser:
    sub = str(payload.get("sub") or "").strip()
    email = str(payload.get("email") or "").strip()
    if not sub or not email:
        raise _unauthorized("Token missing required user claims")
    metadata = payload.get("user_metadata")
    meta_dict = metadata if isinstance(metadata, dict) else None
    return AuthenticatedUser(
        id=sub,
        email=email,
        display_name=resolve_display_name(email, meta_dict),
    )


def _verify_test_token(token: str) -> AuthenticatedUser:
    try:
        payload = jwt.decode(
            token,
            _TEST_JWT_SECRET,
            algorithms=["HS256"],
            audience=TEST_JWT_AUDIENCE,
            issuer=TEST_JWT_ISSUER,
            options={"require": ["exp", "sub"]},
        )
    except PyJWTError as exc:
        raise _unauthorized("Invalid or expired token") from exc
    return _user_from_claims(payload)


def _get_jwks_client(supabase_url: str) -> PyJWKClient:
    jwks_url = f"{supabase_url}/auth/v1/.well-known/jwks.json"
    client = _JWKS_CLIENTS.get(jwks_url)
    if client is None:
        client = PyJWKClient(jwks_url, lifespan=300)
        _JWKS_CLIENTS[jwks_url] = client
    return client


def _verify_supabase_asymmetric(
    token: str, algorithm: str, supabase_url: str
) -> AuthenticatedUser:
    try:
        jwks_client = _get_jwks_client(supabase_url)
        signing_key = jwks_client.get_signing_key_from_jwt(token)
    except (
        jwt.PyJWKClientConnectionError,
        urllib.error.URLError,
        TimeoutError,
        OSError,
    ) as exc:
        raise _auth_service_unavailable() from exc
    except (PyJWTError, ValueError) as exc:
        raise _unauthorized("Invalid or expired token") from exc

    try:
        payload = jwt.decode(
            token,
            signing_key.key,
            algorithms=[algorithm],
            audience=SUPABASE_JWT_AUDIENCE,
            issuer=f"{supabase_url}/auth/v1",
            options={"require": ["exp", "sub"]},
        )
    except (PyJWTError, ValueError) as exc:
        raise _unauthorized("Invalid or expired token") from exc
    return _user_from_claims(payload)


def _verify_supabase_via_user_endpoint(
    token: str, supabase_url: str, publishable_key: str | None
) -> AuthenticatedUser:
    if not publishable_key:
        raise _unauthorized("Supabase auth is not configured")
    req = urllib.request.Request(
        f"{supabase_url}/auth/v1/user",
        headers={
            "Authorization": f"Bearer {token}",
            "apikey": publishable_key,
            "Accept": "application/json",
        },
        method="GET",
    )
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            if resp.status >= 500 or resp.status == 429:
                raise _auth_service_unavailable()
            if resp.status != 200:
                raise _unauthorized("Invalid or expired token")
            body = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        if exc.code >= 500 or exc.code == 429:
            raise _auth_service_unavailable() from exc
        raise _unauthorized("Invalid or expired token") from exc
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        raise _auth_service_unavailable() from exc
    except ValueError as exc:
        raise _unauthorized("Invalid or expired token") from exc
    if not isinstance(body, dict):
        raise _unauthorized("Invalid user response")
    user_id = str(body.get("id") or "").strip()
    email = str(body.get("email") or "").strip()
    if not user_id or not email:
        raise _unauthorized("Invalid user response")
    metadata = body.get("user_metadata")
    meta_dict = metadata if isinstance(metadata, dict) else None
    return AuthenticatedUser(
        id=user_id,
        email=email,
        display_name=resolve_display_name(email, meta_dict),
    )


def verify_access_token(token: str, settings: Settings) -> AuthenticatedUser:
    if settings.test_auth_enabled:
        return _verify_test_token(token)
    if not settings.supabase_url:
        raise _unauthorized("Supabase auth is not configured")
    try:
        header = jwt.get_unverified_header(token)
    except PyJWTError as exc:
        raise _unauthorized("Malformed token") from exc
    alg = str(header.get("alg") or "")
    if alg in ASYMMETRIC_ALGORITHMS:
        return _verify_supabase_asymmetric(token, alg, settings.supabase_url)
    if alg == "HS256":
        return _verify_supabase_via_user_endpoint(
            token, settings.supabase_url, settings.supabase_publishable_key
        )
    raise _unauthorized("Unsupported token algorithm")


def get_current_user(request: Request) -> AuthenticatedUser:
    token = _extract_bearer_token(request.headers.get("Authorization"))
    settings = get_settings()
    return verify_access_token(token, settings)


class TestLoginRequest(BaseModel):
    email: str
    password: str | None = None
    display_name: str | None = None

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned or "@" not in cleaned:
            raise ValueError("A valid email address is required.")
        return cleaned


@router.get("/config")
def get_auth_config() -> dict[str, Any]:
    settings = get_settings()
    if settings.test_auth_enabled:
        return {
            "mode": "test",
            "supabase_url": None,
            "supabase_publishable_key": None,
        }
    return {
        "mode": "supabase",
        "supabase_url": settings.supabase_url,
        "supabase_publishable_key": settings.supabase_publishable_key,
    }


@router.post("/test-login")
def test_login(payload: TestLoginRequest) -> dict[str, Any]:
    settings = get_settings()
    if not settings.test_auth_enabled:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    token = issue_test_token(payload.email, payload.display_name)
    user = _verify_test_token(token)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "email": user.email,
            "display_name": user.display_name,
        },
    }


CurrentUser = Annotated[AuthenticatedUser, Depends(get_current_user)]
