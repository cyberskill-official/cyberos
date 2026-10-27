"""The vector store contract (PoC-A2): what ingestion and search see, whatever the backend."""

import asyncio
import re
from datetime import timedelta

import pytest

from cyberos_ai.core.access import Access
from cyberos_ai.infrastructure.qdrant import QdrantVectorStore
from cyberos_ai.services.ingestion import ingest_documents
from tests.contract.conftest import T1, T2, T3, DownEmbedder, FakeEmbedder

ANY = [1.0, 1.0, 0.5, 0.25]


def write(path, spec_id, sections: int, changed: dict[int, str] | None = None):
    changed = changed or {}
    body = "\n\n".join(f"# {i}. Section {i}\n{changed.get(i, f'Text of section {i}.')}" for i in range(sections))
    path.write_text(f"---\nid: {spec_id}\n---\n{body}\n")
    return path


async def ingest(paths, store, embedder=None, at=T1):
    return await ingest_documents(paths, embedder=embedder or FakeEmbedder(), vectors=store, observed_at=at)


async def contents(store, as_of=None, spec_id=None) -> list[str]:
    hits = await store.search(ANY, limit=1000, as_of=as_of, access=Access.everything())
    return sorted(h.content for h in hits if spec_id is None or h.spec_id == spec_id)


async def test_ingesting_unchanged_documents_again_embeds_and_writes_nothing(tmp_path, vector_store):
    docs = [write(tmp_path / "a.md", "SDD-A", 60), write(tmp_path / "b.md", "SDD-B", 40)]
    embedder = FakeEmbedder()
    await ingest(docs, vector_store, embedder)
    batches = list(embedder.batches)

    report = await ingest(docs, vector_store, embedder, at=T2)

    assert (report.added, report.closed) == (0, 0)
    assert embedder.batches == batches
    assert len(await vector_store.known_chunk_keys("SDD-A")) == 60
    assert len(await vector_store.known_chunk_keys("SDD-B")) == 40


async def test_reingesting_a_shorter_document_closes_its_stale_chunks_and_keeps_them(tmp_path, vector_store):
    doc = write(tmp_path / "a.md", "SDD-A", 5)
    await ingest([doc, write(tmp_path / "b.md", "SDD-B", 2)], vector_store)

    write(doc, "SDD-A", 3)
    report = await ingest([doc], vector_store, at=T2)

    assert (report.added, report.closed) == (0, 2)
    assert len(await contents(vector_store)) == 5  # 3 left of SDD-A, SDD-B untouched
    assert len(await contents(vector_store, as_of=T2 - timedelta(hours=1))) == 7  # the closed 2 stay for the past


async def test_a_changed_section_is_embedded_again_and_its_old_version_closed(tmp_path, vector_store):
    doc = write(tmp_path / "a.md", "SDD-A", 3)
    await ingest([doc], vector_store)

    write(doc, "SDD-A", 3, changed={1: "New text of section 1."})
    report = await ingest([doc], vector_store, at=T2)

    assert (report.added, report.closed) == (1, 1)
    assert await contents(vector_store) == ["New text of section 1.", "Text of section 0.", "Text of section 2."]
    before = await contents(vector_store, as_of=T2 - timedelta(hours=1))
    assert before == ["Text of section 0.", "Text of section 1.", "Text of section 2."]


async def test_a_section_put_back_later_gets_a_new_point_from_that_time(tmp_path, vector_store):
    doc = write(tmp_path / "a.md", "SDD-A", 2)
    await ingest([doc], vector_store)
    write(doc, "SDD-A", 1)
    await ingest([doc], vector_store, at=T2)

    write(doc, "SDD-A", 2)
    report = await ingest([doc], vector_store, at=T3)

    assert report.added == 1

    async def section_1(at):
        hits = await vector_store.search(ANY, limit=1000, as_of=at, access=Access.everything())
        return [h.valid_from for h in hits if h.content == "Text of section 1."]

    assert await section_1(T1 + timedelta(hours=1)) == [T1]
    assert await section_1(T2 + timedelta(hours=1)) == []
    assert await section_1(T3 + timedelta(hours=1)) == [T3]


async def test_the_same_document_saved_with_windows_line_endings_changes_nothing(tmp_path, vector_store):
    doc = write(tmp_path / "a.md", "SDD-A", 3)
    await ingest([doc], vector_store)

    doc.write_bytes(doc.read_bytes().replace(b"\n", b"\r\n"))
    report = await ingest([doc], vector_store, at=T2)

    assert (report.added, report.closed) == (0, 0)


async def test_a_run_that_fails_while_embedding_is_completed_by_the_next(tmp_path, vector_store):
    doc = write(tmp_path / "a.md", "SDD-A", 2)
    await ingest([doc], vector_store)
    write(doc, "SDD-A", 2, changed={1: "New text of section 1."})

    with pytest.raises(RuntimeError, match="embedding service down"):
        await ingest([doc], vector_store, DownEmbedder(), at=T2)
    report = await ingest([doc], vector_store, at=T3)

    assert (report.added, report.closed) == (1, 1)
    assert await contents(vector_store) == ["New text of section 1.", "Text of section 0."]


async def test_a_failed_embedding_closes_nothing(tmp_path, vector_store):
    doc = write(tmp_path / "a.md", "SDD-A", 3)
    await ingest([doc], vector_store)
    keys = await vector_store.known_chunk_keys("SDD-A")
    write(doc, "SDD-A", 3, changed={1: "New text of section 1."})

    with pytest.raises(RuntimeError):
        await ingest([doc], vector_store, DownEmbedder(), at=T2)

    assert await vector_store.known_chunk_keys("SDD-A") == keys
    assert await contents(vector_store) == ["Text of section 0.", "Text of section 1.", "Text of section 2."]


async def test_embeddings_are_requested_in_batches_of_at_most_100(tmp_path, vector_store):
    embedder = FakeEmbedder()

    await ingest([write(tmp_path / "a.md", "SDD-A", 250)], vector_store, embedder)

    assert sorted(embedder.batches, reverse=True) == [100, 100, 50]


async def test_deleting_a_source_removes_all_its_points_past_and_present(tmp_path, vector_store):
    doc = write(tmp_path / "a.md", "SDD-A", 3)
    await ingest([doc, write(tmp_path / "b.md", "SDD-B", 2)], vector_store)
    write(doc, "SDD-A", 2)
    await ingest([doc], vector_store, at=T2)  # one closed point

    assert await vector_store.delete_source("SDD-A") == 3
    for at in (None, T1 + timedelta(hours=1)):
        hits = await vector_store.search(ANY, limit=1000, as_of=at, access=Access.everything())
        assert {h.spec_id for h in hits} == {"SDD-B"}
    assert await vector_store.known_chunk_keys("SDD-A") == set()


async def test_deleting_an_unknown_source_removes_nothing(vector_store):
    assert await vector_store.delete_source("SDD-NONE") == 0


async def test_at_the_revision_time_the_new_version_is_valid_and_the_old_is_not(tmp_path, vector_store):
    doc = write(tmp_path / "a.md", "SDD-A", 2)
    await ingest([doc], vector_store)
    write(doc, "SDD-A", 2, changed={1: "New text of section 1."})
    await ingest([doc], vector_store, at=T2)

    assert await contents(vector_store, as_of=T2) == ["New text of section 1.", "Text of section 0."]
    assert await contents(vector_store, as_of=T2 - timedelta(microseconds=1)) == [
        "Text of section 0.",
        "Text of section 1.",
    ]


async def test_search_hits_are_sorted_by_score_and_carry_their_identity_and_revision(tmp_path, vector_store):
    doc = write(tmp_path / "a.md", "SDD-A", 4, changed={2: "A much longer text for section two."})
    await ingest([doc], vector_store)

    # FakeEmbedder's vectors differ in direction only by the text length: this one points exactly at section two
    [query] = await FakeEmbedder().embed(["# 2. Section 2\nA much longer text for section two."])
    hits = await vector_store.search(query, limit=3, access=Access.everything())

    assert len(hits) == 3
    assert [h.score for h in hits] == sorted((h.score for h in hits), reverse=True)
    assert hits[0].content == "A much longer text for section two."
    assert all(h.spec_id == "SDD-A" and h.valid_from == T1 for h in hits)
    assert all(re.fullmatch(r"[0-9a-f]{16}-0", h.chunk_key) for h in hits)
    assert all(h.revision and h.revision.startswith("sha-") for h in hits)
    assert hits[0].headings == ["# 2. Section 2"]


async def test_two_concurrent_revisions_of_one_source_leave_one_open_row_per_key(tmp_path, vector_store, request):
    if isinstance(vector_store, QdrantVectorStore):
        # documents today's behaviour: two runs a second apart each write their own open point per key
        request.applymarker(pytest.mark.xfail(strict=True, reason="no lock in the Qdrant store"))
    doc = write(tmp_path / "a.md", "SDD-A", 5)

    await asyncio.gather(ingest([doc], vector_store), ingest([doc], vector_store, at=T1 + timedelta(seconds=1)))

    hits = await vector_store.search(ANY, limit=1000, access=Access.everything())
    assert sorted(h.chunk_key for h in hits) == sorted({h.chunk_key for h in hits})
    assert {h.chunk_key for h in hits} == await vector_store.known_chunk_keys("SDD-A")
    assert len(hits) == 5


async def test_a_search_still_fills_its_limit_when_most_chunks_are_closed(tmp_path, vector_store):
    doc = write(tmp_path / "a.md", "SDD-A", 60)
    await ingest([doc], vector_store)
    write(doc, "SDD-A", 10)
    await ingest([doc], vector_store, at=T2)  # closes 50

    assert len(await vector_store.search(ANY, limit=15, access=Access.everything())) == 10
    assert (
        len(await vector_store.search(ANY, limit=15, as_of=T2 - timedelta(hours=1), access=Access.everything())) == 15
    )
