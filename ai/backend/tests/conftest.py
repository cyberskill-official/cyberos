"""Shared test helpers: settings for an app under test, and Supabase user tokens it accepts."""

import time

import jwt
import pytest

from cyberos_ai.core.config import Settings

SUPABASE_URL = "https://project.supabase.co"
JWT_SECRET = "test-jwt-secret-at-least-32-bytes-long!!"


# Variables the app reads from the environment. Tests build their settings explicitly, so values exported for a local
# run (`uv run --env-file ../.env pytest`, e.g. Ollama's OPENAI_BASE_URL) must not leak in. NEO4J_* stay: the Neo4j
# integration tests use them.
_APP_ENV = (
    "OPENAI_API_KEY",
    "OPENAI_BASE_URL",
    "LLM_MODEL",
    "EMBEDDING_MODEL",
    "EMBEDDING_DIMENSIONS",
    "QDRANT_URL",
    "QDRANT_COLLECTION",
    "RERANKER_URL",
    "SUPABASE_URL",
    "SUPABASE_JWT_SECRET",
)


@pytest.fixture(autouse=True)
def _isolate_app_settings(monkeypatch):
    for name in _APP_ENV:
        monkeypatch.delenv(name, raising=False)


def make_settings(**overrides) -> Settings:
    values = {
        "openai_api_key": "sk-test",
        "qdrant_url": "http://unused",
        "neo4j_uri": "bolt://unused:7687",
        "neo4j_password": "unused",
        "reranker_url": "http://unused",
        "supabase_url": SUPABASE_URL,
        "supabase_jwt_secret": JWT_SECRET,
    } | overrides
    return Settings(_env_file=None, **values)


def user_token(**overrides) -> str:
    now = int(time.time())
    claims = {
        "sub": "7b1e0000-0000-4000-8000-000000000001",
        "aud": "authenticated",
        "iss": f"{SUPABASE_URL}/auth/v1",
        "exp": now + 3600,
    } | overrides
    return jwt.encode(claims, JWT_SECRET, algorithm="HS256")


def auth_headers(**overrides) -> dict[str, str]:
    return {"Authorization": f"Bearer {user_token(**overrides)}"}
