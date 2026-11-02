"""Shared test helpers: settings for an app under test, Supabase user tokens it accepts, a Postgres schema per test."""

import os
import time
import uuid

import jwt
import pytest
from neo4j import AsyncGraphDatabase
from neo4j.exceptions import ServiceUnavailable

from cyberos_ai.core.config import Settings
from cyberos_ai.core.exceptions import DependencyUnavailableError
from cyberos_ai.infrastructure.postgres.pool import create_pool

SUPABASE_URL = "https://project.supabase.co"
JWT_SECRET = "test-jwt-secret-at-least-32-bytes-long!!"


# Variables the app reads from the environment. Tests build their settings explicitly, so values exported for a local
# run (`uv run --env-file ../.env pytest`, e.g. Ollama's OPENAI_BASE_URL) must not leak in. NEO4J_* and POSTGRES_URL
# stay: the Neo4j and Postgres integration tests use them.
_KEEP = {"NEO4J_URI", "NEO4J_PASSWORD", "POSTGRES_URL"}


@pytest.fixture(autouse=True)
def _isolate_app_settings(monkeypatch):
    for field in Settings.model_fields:
        if field.upper() not in _KEEP:
            monkeypatch.delenv(field.upper(), raising=False)


def make_settings(**overrides) -> Settings:
    values = {
        "openai_api_key": "sk-test",
        "openai_base_url": "http://localhost:11434/v1",
        "qdrant_url": "http://unused",
        "neo4j_uri": "bolt://unused:7687",
        "neo4j_password": "unused",
        "reranker_url": "http://unused",
        "redis_url": "redis://unused:6379/0",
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


@pytest.fixture
def pg_schema() -> str:
    return f"test_{uuid.uuid4().hex[:8]}"


@pytest.fixture
async def pg_pool(pg_schema):
    """A pool on the Postgres of POSTGRES_URL whose search_path is a fresh schema, dropped afterwards (PoC-A2).

    Skips without POSTGRES_URL or a reachable server; POSTGRES_REQUIRED=1 turns that into a failure."""
    unavailable = pytest.fail if os.environ.get("POSTGRES_REQUIRED") == "1" else pytest.skip
    url = os.environ.get("POSTGRES_URL")
    if not url:
        unavailable("POSTGRES_URL not set")
    try:
        pool = await create_pool(make_settings(postgres_url=url), schema=pg_schema)
    except DependencyUnavailableError as exc:
        unavailable(str(exc))
    yield pool
    await pool.execute(f'DROP SCHEMA IF EXISTS "{pg_schema}" CASCADE')
    await pool.close()


@pytest.fixture
async def neo4j():
    """A driver on the Neo4j of NEO4J_URI; skips without one (fails with NEO4J_REQUIRED=1)."""
    # NEO4J_REQUIRED=1 (CI) turns a missing Neo4j into a failure, so a green run always includes these tests
    unavailable = pytest.fail if os.environ.get("NEO4J_REQUIRED") == "1" else pytest.skip
    uri, password = os.environ.get("NEO4J_URI"), os.environ.get("NEO4J_PASSWORD")
    if not uri or not password:
        unavailable("NEO4J_URI / NEO4J_PASSWORD not set")
    driver = AsyncGraphDatabase.driver(uri, auth=("neo4j", password))
    try:
        await driver.verify_connectivity()
    except (ServiceUnavailable, OSError):
        await driver.close()
        unavailable(f"Neo4j not reachable at {uri}")
    yield driver
    await driver.close()


class EveryDocument:
    """Documents of a test agent without document tools: every document is readable (PoC-B session filtering)."""

    async def visible_ids(self, ids):
        return set(ids)

    async def hidden_ids(self, ids):
        return set()
