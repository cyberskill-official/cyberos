"""Fixtures that run one test on every memory backend (PoC-A2, #297): the ports are a contract both must keep."""

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from qdrant_client import AsyncQdrantClient

from cyberos_ai.infrastructure.document_store import QdrantDocumentStore
from cyberos_ai.infrastructure.neo4j import Neo4jService
from cyberos_ai.infrastructure.postgres.pg_document_store import PgDocumentStore
from cyberos_ai.infrastructure.postgres.pg_graph_store import PgGraphStore
from cyberos_ai.infrastructure.postgres.pg_vector_store import PgVectorStore
from cyberos_ai.infrastructure.qdrant import QdrantVectorStore
from tests.contract.graph_probes import CypherProbe, SqlProbe

DIMENSIONS = 4
T1 = datetime(2026, 10, 1, tzinfo=UTC)
T2 = T1 + timedelta(days=1)
T3 = T2 + timedelta(days=1)


class FakeEmbedder:
    """Deterministic 4-dimensional vectors; records the size of every batch."""

    def __init__(self):
        self.batches: list[int] = []

    async def embed(self, texts):
        self.batches.append(len(texts))
        return [[float(len(t)), 1.0, 0.5, 0.25] for t in texts]


class DownEmbedder:
    async def embed(self, texts):
        raise RuntimeError("embedding service down")


@pytest.fixture(params=["qdrant", "postgres"])
def vector_store(request):
    """A fresh, ensured vector store of 4-dimensional vectors on each backend."""
    return request.getfixturevalue(f"{request.param}_vector_store")


@pytest.fixture
async def qdrant_vector_store():
    client = AsyncQdrantClient(location=":memory:")
    store = QdrantVectorStore(client, collection="contract_chunks", dimensions=DIMENSIONS)
    await store.ensure()
    yield store
    await client.close()


@pytest.fixture
async def postgres_vector_store(pg_pool, pg_schema):
    store = PgVectorStore(pg_pool, schema=pg_schema, dimensions=DIMENSIONS)
    await store.ensure()
    return store


@pytest.fixture(params=["qdrant", "postgres"])
def document_store(request):
    """A fresh, ensured document store of each backend."""
    return request.getfixturevalue(f"{request.param}_document_store")


@pytest.fixture
async def qdrant_document_store():
    client = AsyncQdrantClient(location=":memory:")
    store = QdrantDocumentStore(client, collection="contract_documents")
    await store.ensure()
    yield store
    await client.close()


@pytest.fixture
async def postgres_document_store(pg_pool, pg_schema):
    store = PgDocumentStore(pg_pool, schema=pg_schema, dimensions=DIMENSIONS)
    await store.ensure()
    return store


@pytest.fixture
def tag() -> str:
    """A unique marker for a graph test's ids: on the shared dev Neo4j its nodes are deleted afterwards."""
    return f"t{uuid.uuid4().hex[:8]}"


@pytest.fixture(params=["neo4j", "postgres"])
def graph_backend(request):
    """(store, probe) on each backend."""
    return request.getfixturevalue(f"{request.param}_graph")


@pytest.fixture
def graph_store(graph_backend):
    return graph_backend[0]


@pytest.fixture
def graph_probe(graph_backend):
    return graph_backend[1]


@pytest.fixture
async def neo4j_graph(neo4j, tag):
    yield Neo4jService(neo4j), CypherProbe(neo4j)
    await neo4j.execute_query("MATCH (n) WHERE n.id CONTAINS $tag DETACH DELETE n", tag=tag)


@pytest.fixture
async def postgres_graph(pg_pool, pg_schema):
    store = PgGraphStore(pg_pool, schema=pg_schema, dimensions=DIMENSIONS)
    await store.ensure()
    return store, SqlProbe(pg_pool)
