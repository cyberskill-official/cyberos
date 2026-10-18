"""Fixtures that run one test on every memory backend (PoC-A2, #297): the ports are a contract both must keep."""

from datetime import UTC, datetime, timedelta

import pytest
from qdrant_client import AsyncQdrantClient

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


@pytest.fixture(params=["qdrant"])
async def vector_store(request):
    """A fresh, ensured vector store of 4-dimensional vectors."""
    client = AsyncQdrantClient(location=":memory:")
    store = QdrantVectorStore(client, collection="contract_chunks", dimensions=DIMENSIONS)
    await store.ensure()
    yield store
    await client.close()
