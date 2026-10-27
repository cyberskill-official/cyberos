import httpx
import pytest
from neo4j import AsyncGraphDatabase
from neo4j.exceptions import AuthError
from qdrant_client import AsyncQdrantClient
from qdrant_client.http.exceptions import UnexpectedResponse

from cyberos_ai.core.access import Access
from cyberos_ai.core.exceptions import DependencyUnavailableError
from cyberos_ai.infrastructure.neo4j import Neo4jService
from cyberos_ai.infrastructure.qdrant import search_chunks


async def test_an_unreachable_neo4j_is_reported_as_unavailable():
    driver = AsyncGraphDatabase.driver(
        "bolt://127.0.0.1:9", auth=("neo4j", "x"), connection_timeout=1, max_transaction_retry_time=1
    )
    try:
        with pytest.raises(DependencyUnavailableError) as excinfo:
            await Neo4jService(driver).neighborhoods(["users"], access=Access.everything())
    finally:
        await driver.close()
    assert excinfo.value.dependency == "neo4j"


async def test_an_unreachable_qdrant_is_reported_as_unavailable():
    client = AsyncQdrantClient(url="http://127.0.0.1:9", timeout=1, check_compatibility=False)
    try:
        with pytest.raises(DependencyUnavailableError) as excinfo:
            await search_chunks(client, "sdd_specs", [0.1] * 4, limit=3)
    finally:
        await client.close()
    assert excinfo.value.dependency == "qdrant"


class _Raising:
    """Stands in for a Qdrant client or a Neo4j driver whose every query fails with `error`."""

    def __init__(self, error):
        self._error = error

    async def query_points(self, *args, **kwargs):
        raise self._error

    async def execute_query(self, *args, **kwargs):
        raise self._error


async def test_a_missing_collection_is_reported_as_unavailable_with_what_to_run():
    missing = UnexpectedResponse(404, "Not Found", b"Collection `sdd_specs` doesn't exist!", httpx.Headers())
    with pytest.raises(DependencyUnavailableError) as excinfo:
        await search_chunks(_Raising(missing), "sdd_specs", [0.1] * 4, limit=3)
    assert excinfo.value.dependency == "qdrant"
    assert "init-db" in str(excinfo.value)


async def test_wrong_neo4j_credentials_are_reported_as_unavailable():
    with pytest.raises(DependencyUnavailableError) as excinfo:
        await Neo4jService(_Raising(AuthError("The client is unauthorized"))).neighborhoods(
            ["users"], access=Access.everything()
        )
    assert excinfo.value.dependency == "neo4j"
