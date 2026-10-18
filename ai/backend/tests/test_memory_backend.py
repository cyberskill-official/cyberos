import pytest
from qdrant_client.async_qdrant_remote import AsyncQdrantRemote

from cyberos_ai.infrastructure.document_store import QdrantDocumentStore
from cyberos_ai.infrastructure.memory_backend import build_memory
from cyberos_ai.infrastructure.neo4j import Neo4jService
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


async def test_the_postgres_backend_is_not_built_yet():
    settings = make_settings(memory_backend="postgres", postgres_url="postgresql://u:p@127.0.0.1:9/db")

    with pytest.raises(NotImplementedError):
        async with build_memory(settings):
            pass
