import pytest
from qdrant_client.async_qdrant_remote import AsyncQdrantRemote

from cyberos_ai.core.access import Access
from cyberos_ai.core.exceptions import DependencyUnavailableError
from cyberos_ai.infrastructure import memory_backend
from cyberos_ai.infrastructure.document_store import QdrantDocumentStore
from cyberos_ai.infrastructure.memory_backend import build_memory
from cyberos_ai.infrastructure.neo4j import Neo4jService
from cyberos_ai.infrastructure.postgres.pg_document_store import PgDocumentStore
from cyberos_ai.infrastructure.postgres.pg_graph_store import PgGraphStore
from cyberos_ai.infrastructure.postgres.pg_vector_store import PgVectorStore
from cyberos_ai.infrastructure.qdrant import QdrantVectorStore
from tests.conftest import make_settings


async def test_the_default_backend_builds_qdrant_and_neo4j_stores(monkeypatch):
    # unused URLs: building the stores must not connect to anything. qdrant-client checks the server version in a
    # background thread, which only warns; skipped here so its warning does not land on a later test
    monkeypatch.setattr(AsyncQdrantRemote, "_check_compatibility", staticmethod(lambda *args: None))
    async with build_memory(make_settings()) as stores:
        assert stores.backend == "qdrant-neo4j"
        assert isinstance(stores.vectors, QdrantVectorStore)
        assert isinstance(stores.graph, Neo4jService)
        assert isinstance(stores.documents, QdrantDocumentStore)
        assert stores.qdrant is not None and stores.neo4j is not None and stores.pg is None


class FakePool:
    def __init__(self):
        self.closed = False

    async def fetchval(self, query, *args):
        return 1

    async def close(self):
        self.closed = True


async def test_the_postgres_backend_builds_pg_stores_on_one_pool(monkeypatch):
    made = []

    async def create_pool(settings, *, schema=None):
        made.append(FakePool())
        return made[-1]

    monkeypatch.setattr(memory_backend, "create_pool", create_pool)
    settings = make_settings(memory_backend="postgres", postgres_url="postgresql://u:p@127.0.0.1:9/db")

    async with build_memory(settings) as stores:
        assert stores.backend == "postgres" and stores.qdrant is None and stores.neo4j is None
        assert isinstance(stores.vectors, PgVectorStore)
        assert isinstance(stores.graph, PgGraphStore)
        assert isinstance(stores.documents, PgDocumentStore)
        assert stores.vectors._pool is stores.graph._pool is stores.documents._pool is stores.pg
        assert made == []  # nothing connects until first use
        await stores.pg.fetchval("SELECT 1")
        await stores.pg.fetchval("SELECT 1")
        assert len(made) == 1
    assert made[0].closed


async def test_the_app_starts_while_postgres_is_down_and_a_search_says_so():
    settings = make_settings(memory_backend="postgres", postgres_url="postgresql://u:s3cret-pass@127.0.0.1:9/db")

    async with build_memory(settings) as stores:
        with pytest.raises(DependencyUnavailableError, match="postgres") as raised:
            await stores.vectors.search([1.0, 0.0, 0.0, 0.0], 5, access=Access.everything())
        with pytest.raises(DependencyUnavailableError, match="postgres"):
            await stores.graph.neighborhoods(["users"], access=Access.everything())

    assert "s3cret-pass" not in str(raised.value)
