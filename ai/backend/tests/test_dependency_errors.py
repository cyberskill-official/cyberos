import pytest
from neo4j import AsyncGraphDatabase
from qdrant_client import AsyncQdrantClient

from cyberos_ai.core.exceptions import DependencyUnavailableError
from cyberos_ai.infrastructure.neo4j import Neo4jService
from cyberos_ai.infrastructure.qdrant import search_chunks


async def test_an_unreachable_neo4j_is_reported_as_unavailable():
    driver = AsyncGraphDatabase.driver(
        "bolt://127.0.0.1:9", auth=("neo4j", "x"), connection_timeout=1, max_transaction_retry_time=1
    )
    try:
        with pytest.raises(DependencyUnavailableError) as excinfo:
            await Neo4jService(driver).neighborhoods(["users"])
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
