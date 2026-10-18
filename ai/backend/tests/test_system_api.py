import pytest
from httpx import ASGITransport, AsyncClient
from qdrant_client import AsyncQdrantClient, models

from cyberos_ai.infrastructure.document_store import QdrantDocumentStore
from cyberos_ai.infrastructure.memory_backend import MemoryStores
from cyberos_ai.infrastructure.qdrant import QdrantVectorStore
from cyberos_ai.main import create_app
from tests.conftest import auth_headers, make_settings


def settings():
    return make_settings()


@pytest.fixture
async def qdrant():
    client = AsyncQdrantClient(location=":memory:")
    yield client
    await client.close()


class NoGraph:
    async def ensure(self):
        pass


def stores_on(qdrant) -> MemoryStores:
    return MemoryStores(
        backend="qdrant-neo4j",
        vectors=QdrantVectorStore(qdrant, collection="sdd_specs", dimensions=1536),
        graph=NoGraph(),
        documents=QdrantDocumentStore(qdrant, collection="sdd_documents"),
        qdrant=qdrant,
        neo4j=None,
        pg=None,
    )


@pytest.fixture
def app(qdrant):
    app = create_app(settings())
    app.state.stores = stores_on(qdrant)
    return app


async def request(app, method: str, path: str, headers=None):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        return await client.request(method, path, headers=auth_headers() if headers is None else headers)


async def test_init_db_needs_a_signed_in_user(app):
    response = await request(app, "POST", "/api/v1/system/init-db", headers={})

    assert response.status_code == 401
    assert response.json()["error"] == "UNAUTHENTICATED"
    assert response.headers["www-authenticate"] == "Bearer"


async def test_init_db_creates_the_specs_collection_with_cosine_distance(app, qdrant):
    response = await request(app, "POST", "/api/v1/system/init-db")

    assert response.status_code == 200
    assert response.json() == {"backend": "qdrant-neo4j", "collection": "sdd_specs", "created": True}
    vectors = (await qdrant.get_collection("sdd_specs")).config.params.vectors
    assert vectors.size == 1536
    assert vectors.distance == models.Distance.COSINE


async def test_init_db_twice_keeps_the_existing_collection(app):
    await request(app, "POST", "/api/v1/system/init-db")

    response = await request(app, "POST", "/api/v1/system/init-db")

    assert response.status_code == 200
    assert response.json() == {"backend": "qdrant-neo4j", "collection": "sdd_specs", "created": False}


async def test_init_db_reports_an_unreachable_qdrant_as_503():
    app = create_app(settings())
    app.state.stores = stores_on(AsyncQdrantClient(url="http://127.0.0.1:9", timeout=2, check_compatibility=False))

    response = await request(app, "POST", "/api/v1/system/init-db")

    assert response.status_code == 503
    assert response.json()["error"] == "QDRANT_UNAVAILABLE"


async def test_swagger_ui_is_served(app):
    response = await request(app, "GET", "/docs")

    assert response.status_code == 200
    assert "swagger-ui" in response.text


def test_app_refuses_to_start_without_settings(monkeypatch, tmp_path):
    monkeypatch.chdir(tmp_path)
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)

    with pytest.raises(Exception, match="openai_api_key"):
        create_app()


async def test_init_db_refuses_an_existing_collection_of_another_size(app, qdrant):
    await qdrant.create_collection(
        "sdd_specs", vectors_config=models.VectorParams(size=1024, distance=models.Distance.COSINE)
    )

    response = await request(app, "POST", "/api/v1/system/init-db")

    assert response.status_code == 409
    assert response.json()["error"] == "COLLECTION_MISMATCH"
    assert "1024" in response.json()["message"] and "1536" in response.json()["message"]


def test_the_app_logs_its_own_info_messages():
    import logging

    create_app(settings())

    assert logging.getLogger("cyberos_ai.services.retrieval").isEnabledFor(logging.INFO)


def test_startup_logs_the_tools_as_an_openai_schema_array(caplog):
    import json
    import logging

    caplog.set_level(logging.INFO)

    app = create_app(settings())

    line = next(r.getMessage() for r in caplog.records if r.getMessage().startswith("[ToolRegistry]"))
    schemas = json.loads(line.split(" ", 2)[2])
    assert {s["function"]["name"] for s in schemas} == set(app.state.tools.names)
    assert all(s["type"] == "function" for s in schemas)


async def test_health_answers_without_a_token_for_container_healthchecks(app):
    response = await request(app, "GET", "/health", headers={})

    assert response.status_code == 200 and response.json() == {"status": "ok"}


async def test_init_db_reports_the_backend(app):
    response = await request(app, "POST", "/api/v1/system/init-db")

    assert response.json()["backend"] == "qdrant-neo4j"
