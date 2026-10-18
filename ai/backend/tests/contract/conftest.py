"""Fixtures that run one test on every memory backend (PoC-A2, #297): the ports are a contract both must keep."""

from datetime import UTC, datetime, timedelta

import pytest
from qdrant_client import AsyncQdrantClient

from cyberos_ai.infrastructure.document_store import QdrantDocumentStore
from cyberos_ai.infrastructure.postgres.pg_document_store import PgDocumentStore
from cyberos_ai.infrastructure.postgres.pg_vector_store import PgVectorStore
from cyberos_ai.infrastructure.qdrant import QdrantVectorStore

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
