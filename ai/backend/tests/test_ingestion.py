import re
import uuid
from datetime import UTC, datetime, timedelta

import pytest
from qdrant_client import AsyncQdrantClient, models

from cyberos_ai.core.access import Access
from cyberos_ai.infrastructure.qdrant import QdrantVectorStore, ensure_collection
from cyberos_ai.services.ingestion import ingest_documents
from tests.contract.conftest import FakeEmbedder

COLLECTION = "sdd_specs"
T1 = datetime(2026, 10, 1, tzinfo=UTC)
T2 = T1 + timedelta(days=1)
T3 = T2 + timedelta(days=1)


@pytest.fixture
async def qdrant():
    client = AsyncQdrantClient(location=":memory:")
    await ensure_collection(client, COLLECTION, 4)
    yield client
    await client.close()


def write(path, spec_id, sections: int, changed: dict[int, str] | None = None):
    changed = changed or {}
    body = "\n\n".join(f"# {i}. Section {i}\n{changed.get(i, f'Text of section {i}.')}" for i in range(sections))
    path.write_text(f"---\nid: {spec_id}\n---\n{body}\n")
    return path


async def count(qdrant) -> int:
    return (await qdrant.count(COLLECTION, exact=True)).count


async def current(qdrant) -> int:
    still_valid = models.Filter(must=[models.IsEmptyCondition(is_empty=models.PayloadField(key="valid_to"))])
    return (await qdrant.count(COLLECTION, count_filter=still_valid, exact=True)).count


async def payloads(qdrant, open_only=False) -> list[dict]:
    points, _ = await qdrant.scroll(COLLECTION, limit=1000, with_payload=True)
    found = [p.payload for p in points]
    return [p for p in found if p.get("valid_to") is None] if open_only else found


def store(qdrant) -> QdrantVectorStore:
    return QdrantVectorStore(qdrant, collection=COLLECTION, dimensions=4)


async def ingest(paths, qdrant, embedder=None, at=T1):
    return await ingest_documents(paths, embedder=embedder or FakeEmbedder(), vectors=store(qdrant), observed_at=at)


async def test_each_chunk_becomes_one_point_with_its_provenance(tmp_path, qdrant):
    doc = write(tmp_path / "auth.md", "SDD-AUTH-001", sections=3)

    report = await ingest([doc], qdrant)

    assert (report.documents, report.chunks, report.added, report.closed) == (1, 3, 3, 0)
    payload = sorted(await payloads(qdrant), key=lambda p: p["chunk_index"])[1]
    key, revision = payload.pop("chunk_key"), payload.pop("revision")
    assert re.fullmatch(r"[0-9a-f]{16}-0", key)
    assert re.fullmatch(r"sha-[0-9a-f]{12}", revision)
    assert payload == {
        "spec_id": "SDD-AUTH-001",
        "headings": ["# 1. Section 1"],
        "content": "Text of section 1.",
        "status": "APPROVED",
        "chunk_index": 1,
        "valid_from": T1.isoformat(),
        "valid_to": None,
        "project_id": "CyberOS",
    }


async def test_points_written_before_chunk_keys_are_replaced(tmp_path, qdrant):
    legacy = models.PointStruct(
        id=str(uuid.uuid4()),
        vector=[1.0, 1.0, 0.5, 0.25],
        payload={"spec_id": "SDD-A", "headings": [], "content": "old", "status": "APPROVED", "chunk_index": 0},
    )
    await qdrant.upsert(COLLECTION, points=[legacy])

    await ingest([write(tmp_path / "a.md", "SDD-A", 2)], qdrant)

    assert sorted(p["content"] for p in await payloads(qdrant)) == ["Text of section 0.", "Text of section 1."]


async def test_spec_id_falls_back_to_the_file_name(tmp_path, qdrant):
    doc = tmp_path / "SDD-NOID-009.md"
    doc.write_text("# A\nText.\n")

    await ingest([doc], qdrant)

    points, _ = await qdrant.scroll(COLLECTION, with_payload=True)
    assert points[0].payload["spec_id"] == "SDD-NOID-009"


async def test_the_status_comes_from_the_frontmatter_and_defaults_to_approved(tmp_path, qdrant):
    draft = tmp_path / "draft.md"
    draft.write_text("---\nid: SPC-8\nstatus: DRAFT\n---\n# A\nText.\n")
    approved = write(tmp_path / "approved.md", "SPC-9", sections=1)

    await ingest([draft, approved], qdrant)

    points, _ = await qdrant.scroll(COLLECTION, with_payload=True)
    assert {p.payload["spec_id"]: p.payload["status"] for p in points} == {"SPC-8": "DRAFT", "SPC-9": "APPROVED"}


async def test_two_documents_with_the_same_spec_id_are_refused(tmp_path, qdrant):
    docs = [write(tmp_path / "a.md", "SDD-DUP", 1), write(tmp_path / "b.md", "SDD-DUP", 1)]

    with pytest.raises(ValueError, match="SDD-DUP"):
        await ingest(docs, qdrant)
    assert await count(qdrant) == 0


async def test_whole_documents_go_to_the_document_store(tmp_path, qdrant):
    from cyberos_ai.infrastructure.document_store import QdrantDocumentStore

    documents = QdrantDocumentStore(qdrant, collection="sdd_documents")
    await documents.ensure()
    doc = tmp_path / "pay.md"
    doc.write_text("---\nid: SPC-2\ntitle: Luồng thanh toán\n---\n# 1. Tổng quan\nText.\n")

    await ingest_documents([doc], embedder=FakeEmbedder(), vectors=store(qdrant), documents=documents)

    stored = await documents.get("SPC-2", access=Access.everything())
    assert stored.title == "Luồng thanh toán"
    assert stored.content == doc.read_text()


def point(pid, content, revision, valid_from, valid_to):
    payload = {
        "spec_id": "SPC-2",
        "headings": ["# 1. Tổng quan"],
        "content": content,
        "status": "APPROVED",
        "chunk_index": 0,
        "chunk_key": f"k{pid}-0",
        "revision": revision,
        "valid_from": valid_from.isoformat(),
        "valid_to": valid_to and valid_to.isoformat(),
    }
    return models.PointStruct(id=pid, vector=[1.0, 0.0, 0.0, 0.0], payload=payload)


async def test_closed_chunks_are_left_out_unless_asked_about_their_time(qdrant):
    await qdrant.upsert(
        COLLECTION,
        points=[point(1, "bảng payments", "1", T1, T2), point(2, "bảng payment_transactions", "2", T2, None)],
    )

    async def texts(as_of=None):
        return [
            (h.content, h.revision)
            for h in await store(qdrant).search([1.0, 0.0, 0.0, 0.0], 10, as_of, access=Access.everything())
        ]

    assert await texts() == [("bảng payment_transactions", "2")]
    assert await texts(T1 + timedelta(hours=1)) == [("bảng payments", "1")]
    assert await texts(T1 - timedelta(hours=1)) == []


async def test_chunks_written_before_provenance_count_as_current(qdrant):
    legacy = models.PointStruct(
        id=7,
        vector=[1.0, 0.0, 0.0, 0.0],
        payload={"spec_id": "SPC-1", "headings": [], "content": "Mật khẩu tối thiểu 12 ký tự", "status": "APPROVED"},
    )
    await qdrant.upsert(COLLECTION, points=[legacy])

    hits = await store(qdrant).search([1.0, 0.0, 0.0, 0.0], 10, access=Access.everything())

    assert [(h.content, h.revision, h.chunk_key) for h in hits] == [("Mật khẩu tối thiểu 12 ký tự", None, "")]
