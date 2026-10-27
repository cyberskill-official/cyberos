"""Data hub writes make the semantic cache stale (PoC-B, #297): an answer cached before them is not served after."""

from types import SimpleNamespace

from cyberos_ai.api import data_hub
from tests.contract.conftest import FakeEmbedder


class RecordingCache:
    def __init__(self):
        self.bumped = []

    async def bump_version(self, project_id):
        self.bumped.append(project_id)
        return len(self.bumped)


class Stores:
    def __init__(self):
        self.deleted = []

    async def delete_source(self, spec_id):
        self.deleted.append(spec_id)

    async def delete(self, spec_id):
        self.deleted.append(spec_id)


def request(cache, vectors, documents):
    state = SimpleNamespace(
        cache=cache,
        retriever=SimpleNamespace(_embedder=FakeEmbedder()),
        stores=SimpleNamespace(vectors=vectors, documents=documents),
    )
    return SimpleNamespace(app=SimpleNamespace(state=state))


async def test_ingestion_bumps_the_project_cache(tmp_path, postgres_vector_store, postgres_document_store):
    spec = tmp_path / "SPC-7.md"
    spec.write_text("---\nid: SPC-7\nproject: Mock\n---\n# 1. Mục\nNội dung.\n", encoding="utf-8")
    cache = RecordingCache()

    await data_hub._run_async_ingestion(request(cache, postgres_vector_store, postgres_document_store), spec, "SPC-7")
    await data_hub._run_async_ingestion(request(cache, postgres_vector_store, postgres_document_store), spec, "SPC-7")

    assert cache.bumped == ["Mock"]  # the second run changed nothing


async def test_delete_bumps_the_cache(tmp_path, monkeypatch):
    monkeypatch.setattr(data_hub, "get_knowledge_dir", lambda: tmp_path)
    cache, stores = RecordingCache(), Stores()

    await data_hub.delete_document("SPC-7", request(cache, stores, stores))

    assert stores.deleted == ["SPC-7", "SPC-7"] and cache.bumped
