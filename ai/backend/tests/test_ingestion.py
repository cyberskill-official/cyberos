import re
import uuid
from datetime import UTC, datetime, timedelta

import pytest
from qdrant_client import AsyncQdrantClient, models

from cyberos_ai.infrastructure.qdrant import ensure_collection
from cyberos_ai.services.ingestion import ingest_documents

COLLECTION = "sdd_specs"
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


async def ingest(paths, qdrant, embedder=None, at=T1):
    return await ingest_documents(
        paths, embedder=embedder or FakeEmbedder(), qdrant=qdrant, collection=COLLECTION, observed_at=at
    )


class DownEmbedder:
    async def embed(self, texts):
        raise RuntimeError("embedding service down")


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
    }


async def test_ingesting_unchanged_documents_again_embeds_and_writes_nothing(tmp_path, qdrant):
    docs = [write(tmp_path / "a.md", "SDD-A", 60), write(tmp_path / "b.md", "SDD-B", 40)]
    embedder = FakeEmbedder()
    await ingest(docs, qdrant, embedder)
    batches = list(embedder.batches)

    report = await ingest(docs, qdrant, embedder, at=T2)

    assert (report.added, report.closed) == (0, 0)
    assert embedder.batches == batches
    assert await count(qdrant) == 100


async def test_reingesting_a_shorter_document_closes_its_stale_chunks_and_keeps_them(tmp_path, qdrant):
    doc = write(tmp_path / "a.md", "SDD-A", 5)
    other = write(tmp_path / "b.md", "SDD-B", 2)
    await ingest([doc, other], qdrant)

    write(doc, "SDD-A", 3)
    report = await ingest([doc], qdrant, at=T2)

    assert (report.added, report.closed) == (0, 2)
    assert await current(qdrant) == 5  # 3 left of SDD-A, SDD-B untouched
    assert await count(qdrant) == 7  # the 2 closed chunks stay, for questions about the past


async def test_a_changed_section_is_embedded_again_and_its_old_version_closed(tmp_path, qdrant):
    doc = write(tmp_path / "a.md", "SDD-A", 3)
    await ingest([doc], qdrant)

    write(doc, "SDD-A", 3, changed={1: "New text of section 1."})
    report = await ingest([doc], qdrant, at=T2)

    assert (report.added, report.closed) == (1, 1)
    assert sorted(p["content"] for p in await payloads(qdrant, open_only=True)) == [
        "New text of section 1.",
        "Text of section 0.",
        "Text of section 2.",
    ]
    closed = [(p["content"], p["valid_to"]) for p in await payloads(qdrant) if p["valid_to"] is not None]
    assert closed == [("Text of section 1.", T2.isoformat())]


async def test_a_section_put_back_later_gets_a_new_point_from_that_time(tmp_path, qdrant):
    doc = write(tmp_path / "a.md", "SDD-A", 2)
    await ingest([doc], qdrant)
    write(doc, "SDD-A", 1)
    await ingest([doc], qdrant, at=T2)

    write(doc, "SDD-A", 2)
    report = await ingest([doc], qdrant, at=T3)

    assert report.added == 1
    section_1 = sorted(
        (p for p in await payloads(qdrant) if p["content"] == "Text of section 1."), key=lambda p: p["valid_from"]
    )
    assert [(p["valid_from"], p["valid_to"]) for p in section_1] == [
        (T1.isoformat(), T2.isoformat()),
        (T3.isoformat(), None),
    ]


async def test_points_written_before_chunk_keys_are_replaced(tmp_path, qdrant):
    legacy = models.PointStruct(
        id=str(uuid.uuid4()),
        vector=[1.0, 1.0, 0.5, 0.25],
        payload={"spec_id": "SDD-A", "headings": [], "content": "old", "status": "APPROVED", "chunk_index": 0},
    )
    await qdrant.upsert(COLLECTION, points=[legacy])

    await ingest([write(tmp_path / "a.md", "SDD-A", 2)], qdrant)

    assert sorted(p["content"] for p in await payloads(qdrant)) == ["Text of section 0.", "Text of section 1."]


async def test_the_same_document_saved_with_windows_line_endings_changes_nothing(tmp_path, qdrant):
    doc = write(tmp_path / "a.md", "SDD-A", 3)
    await ingest([doc], qdrant)

    doc.write_bytes(doc.read_bytes().replace(b"\n", b"\r\n"))
    report = await ingest([doc], qdrant, at=T2)

    assert (report.added, report.closed) == (0, 0)


async def test_a_run_that_fails_while_embedding_is_completed_by_the_next(tmp_path, qdrant):
    doc = write(tmp_path / "a.md", "SDD-A", 2)
    await ingest([doc], qdrant)
    write(doc, "SDD-A", 2, changed={1: "New text of section 1."})

    with pytest.raises(RuntimeError, match="embedding service down"):
        await ingest([doc], qdrant, DownEmbedder(), at=T2)
    report = await ingest([doc], qdrant, at=T3)

    assert report.added == 1
    assert sorted(p["content"] for p in await payloads(qdrant, open_only=True)) == [
        "New text of section 1.",
        "Text of section 0.",
    ]


async def test_embeddings_are_requested_in_batches_of_at_most_100(tmp_path, qdrant):
    embedder = FakeEmbedder()

    await ingest([write(tmp_path / "a.md", "SDD-A", 250)], qdrant, embedder)

    assert sorted(embedder.batches, reverse=True) == [100, 100, 50]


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
    from cyberos_ai.infrastructure.document_store import DocumentStore

    documents = DocumentStore(qdrant, collection="sdd_documents")
    await documents.ensure()
    doc = tmp_path / "pay.md"
    doc.write_text("---\nid: SPC-2\ntitle: Luồng thanh toán\n---\n# 1. Tổng quan\nText.\n")

    await ingest_documents([doc], embedder=FakeEmbedder(), qdrant=qdrant, collection=COLLECTION, documents=documents)

    stored = await documents.get("SPC-2")
    assert stored.title == "Luồng thanh toán"
    assert stored.content == doc.read_text()


async def test_deleting_a_source_removes_all_its_points_past_and_present(tmp_path, qdrant):
    from cyberos_ai.services.ingestion import delete_source_chunks

    doc = write(tmp_path / "a.md", "SDD-A", 3)
    other = write(tmp_path / "b.md", "SDD-B", 2)
    await ingest([doc, other], qdrant)
    write(doc, "SDD-A", 2)
    await ingest([doc], qdrant, at=T2)  # one closed point

    assert await delete_source_chunks(qdrant, COLLECTION, "SDD-A") == 3
    assert {p["spec_id"] for p in await payloads(qdrant)} == {"SDD-B"}
