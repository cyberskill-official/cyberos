import pytest
from qdrant_client import AsyncQdrantClient

from cyberos_ai.core.exceptions import DependencyUnavailableError
from cyberos_ai.infrastructure.document_store import QdrantDocumentStore


@pytest.fixture
async def store():
    client = AsyncQdrantClient(location=":memory:")
    s = QdrantDocumentStore(client, collection="sdd_documents")
    await s.ensure()
    yield s
    await client.close()


async def test_a_spec_is_stored_whole_and_read_back_by_id(store):
    await store.put("SPC-2", title="Luồng thanh toán", content="---\nid: SPC-2\n---\n# 1. Tổng quan\n| a | b |\n")

    doc = await store.get("SPC-2")

    assert doc.spec_id == "SPC-2" and doc.title == "Luồng thanh toán"
    assert doc.content == "---\nid: SPC-2\n---\n# 1. Tổng quan\n| a | b |\n"


async def test_storing_again_replaces_the_previous_text(store):
    await store.put("SPC-2", title="v1", content="old")
    await store.put("SPC-2", title="v2", content="new")

    assert (await store.get("SPC-2")).content == "new"


async def test_an_unknown_spec_is_none(store):
    assert await store.get("SPC-404") is None


async def test_ensure_is_idempotent(store):
    await store.ensure()


async def test_an_unreachable_qdrant_is_reported_as_unavailable():
    client = AsyncQdrantClient(url="http://127.0.0.1:9", timeout=1, check_compatibility=False)
    with pytest.raises(DependencyUnavailableError):
        await QdrantDocumentStore(client, collection="sdd_documents").get("SPC-1")
    await client.close()


async def test_all_specs_are_listed_by_id(store):
    await store.put("SPC-2", title="Thanh toán", content="b")
    await store.put("SPC-1", title="Đăng nhập", content="a")

    assert [(d.spec_id, d.title) for d in await store.all()] == [("SPC-1", "Đăng nhập"), ("SPC-2", "Thanh toán")]


async def test_a_deleted_spec_is_gone(store):
    await store.put("SPC-5", title="Từ điển dữ liệu", content="---\nid: SPC-5\n---\n")

    await store.delete("SPC-5")
    await store.delete("SPC-5")  # deleting again is not an error

    assert await store.get("SPC-5") is None
