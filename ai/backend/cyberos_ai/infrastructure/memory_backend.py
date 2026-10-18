"""The memory stores of the configured backend, MEMORY_BACKEND (PoC-A2, #297).

`qdrant-neo4j` keeps chunks and documents in Qdrant and the graph in Neo4j; `postgres` keeps all three in one
Postgres with pgvector. The rest of the app sees only the ports of services/memory_ports.py.
"""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass

import asyncpg
from neo4j import AsyncDriver, AsyncGraphDatabase
from qdrant_client import AsyncQdrantClient

from cyberos_ai.core.config import Settings
from cyberos_ai.infrastructure.document_store import QdrantDocumentStore
from cyberos_ai.infrastructure.neo4j import Neo4jService
from cyberos_ai.infrastructure.qdrant import QdrantVectorStore
from cyberos_ai.services.memory_ports import DocumentStore, GraphStore, VectorStore


@dataclass(frozen=True)
class MemoryStores:
    backend: str
    vectors: VectorStore
    graph: GraphStore
    documents: DocumentStore
    # the raw handles, for the PoC scripts' wipe and probes only
    qdrant: AsyncQdrantClient | None
    neo4j: AsyncDriver | None
    pg: asyncpg.Pool | None


@asynccontextmanager
async def build_memory(settings: Settings) -> AsyncIterator[MemoryStores]:
    """The stores of `settings.memory_backend`; their clients are closed on exit. Nothing connects until first use."""
    if settings.memory_backend == "postgres":
        raise NotImplementedError("the postgres memory backend is wired in a later PoC-A2 task (Task 9)")
    qdrant = AsyncQdrantClient(url=settings.qdrant_url)
    # a search must fail fast when Neo4j is down, not retry for the driver's default 30 s
    neo4j = AsyncGraphDatabase.driver(
        settings.neo4j_uri,
        auth=(settings.neo4j_user, settings.neo4j_password.get_secret_value()),
        connection_timeout=2,
        max_transaction_retry_time=2,
    )
    try:
        yield MemoryStores(
            backend=settings.memory_backend,
            vectors=QdrantVectorStore(
                qdrant, collection=settings.qdrant_collection, dimensions=settings.embedding_dimensions
            ),
            graph=Neo4jService(neo4j),
            documents=QdrantDocumentStore(qdrant, collection=settings.documents_collection),
            qdrant=qdrant,
            neo4j=neo4j,
            pg=None,
        )
    finally:
        await neo4j.close()
        await qdrant.close()
