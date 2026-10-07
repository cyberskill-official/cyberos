import pytest
from httpx import ASGITransport, AsyncClient
from qdrant_client import AsyncQdrantClient, models

from cyberos_ai.core.config import Settings
from cyberos_ai.main import create_app


def settings() -> Settings:
    return Settings(
        _env_file=None,
        openai_api_key="sk-test",
        qdrant_url="http://unused",
        neo4j_uri="bolt://unused:7687",
        neo4j_password="unused",
        reranker_url="http://unused",
    )


@pytest.fixture
async def qdrant():
    client = AsyncQdrantClient(location=":memory:")
    yield client
    await client.close()


@pytest.fixture
def app(qdrant):
    app = create_app(settings())
    app.state.qdrant = qdrant
    return app


async def request(app, method: str, path: str):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        return await client.request(method, path)


async def test_init_db_creates_the_specs_collection_with_cosine_distance(app, qdrant):
    response = await request(app, "POST", "/api/v1/system/init-db")

    assert response.status_code == 200
    assert response.json() == {"collection": "sdd_specs", "created": True}
    vectors = (await qdrant.get_collection("sdd_specs")).config.params.vectors
    assert vectors.size == 1536
    assert vectors.distance == models.Distance.COSINE


async def test_init_db_twice_keeps_the_existing_collection(app):
    await request(app, "POST", "/api/v1/system/init-db")

    response = await request(app, "POST", "/api/v1/system/init-db")

    assert response.status_code == 200
    assert response.json() == {"collection": "sdd_specs", "created": False}


async def test_init_db_reports_an_unreachable_qdrant_as_503():
    app = create_app(settings())
    app.state.qdrant = AsyncQdrantClient(url="http://127.0.0.1:9", timeout=2, check_compatibility=False)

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
