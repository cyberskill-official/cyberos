import pytest
from qdrant_client import AsyncQdrantClient

from cyberos_ai.infrastructure.qdrant import ensure_collection
from cyberos_ai.services.ingestion import ingest_documents

COLLECTION = "sdd_specs"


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


def write(path, spec_id, sections: int):
    body = "\n\n".join(f"# {i}. Section {i}\nText of section {i}." for i in range(sections))
    path.write_text(f"---\nid: {spec_id}\n---\n{body}\n")
    return path


async def count(qdrant) -> int:
    return (await qdrant.count(COLLECTION, exact=True)).count


async def ingest(paths, qdrant, embedder=None):
    return await ingest_documents(paths, embedder=embedder or FakeEmbedder(), qdrant=qdrant, collection=COLLECTION)


async def test_each_chunk_becomes_one_point_with_the_schema_payload(tmp_path, qdrant):
    doc = write(tmp_path / "auth.md", "SDD-AUTH-001", sections=3)

    report = await ingest([doc], qdrant)

    assert (report.documents, report.chunks) == (1, 3)
    assert await count(qdrant) == 3
    points, _ = await qdrant.scroll(COLLECTION, with_payload=True)
    payload = sorted((p.payload for p in points), key=lambda p: p["chunk_index"])[1]
    assert payload == {
        "spec_id": "SDD-AUTH-001",
        "headings": ["# 1. Section 1"],
        "content": "Text of section 1.",
        "status": "APPROVED",
        "chunk_index": 1,
    }


async def test_ingesting_the_same_documents_twice_adds_no_points(tmp_path, qdrant):
    docs = [write(tmp_path / "a.md", "SDD-A", 60), write(tmp_path / "b.md", "SDD-B", 40)]

    await ingest(docs, qdrant)
    assert await count(qdrant) == 100
    await ingest(docs, qdrant)

    assert await count(qdrant) == 100


async def test_reingesting_a_shorter_document_removes_its_stale_chunks(tmp_path, qdrant):
    doc = write(tmp_path / "a.md", "SDD-A", 5)
    other = write(tmp_path / "b.md", "SDD-B", 2)
    await ingest([doc, other], qdrant)

    write(doc, "SDD-A", 3)
    await ingest([doc], qdrant)

    assert await count(qdrant) == 5  # 3 left of SDD-A, SDD-B untouched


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
