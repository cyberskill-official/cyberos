"""Every source reaches the memory as a NormalizedDoc (PoC-B, #297): the SDD files are one such source."""

from dataclasses import replace
from pathlib import Path

import pytest

from cyberos_ai.core.access import PUBLIC, Access
from cyberos_ai.infrastructure.postgres.pg_document_store import PgDocumentStore
from cyberos_ai.infrastructure.postgres.pg_vector_store import PgVectorStore
from cyberos_ai.services.ingestion import SourceConflictError, ingest_documents, ingest_normalized
from cyberos_ai.services.normalized import NormalizedDoc, normalized_from_path
from cyberos_ai.services.provenance import source_revision
from tests.contract.conftest import T1, T2, T3, FakeEmbedder

MOCK = sorted((Path(__file__).parents[1] / "mock_data").glob("SPC-*.md"))
REPO_B = "github_repo:mock/repo-b"


@pytest.fixture
async def stores(pg_pool, pg_schema):
    vectors = PgVectorStore(pg_pool, schema=pg_schema, dimensions=4)
    documents = PgDocumentStore(pg_pool, schema=pg_schema, dimensions=4)
    await vectors.ensure()
    return vectors, documents


def doc(doc_id="GH-repo-b-1", body="# 1. Mục\nNội dung CANARY-7f3a9c2e51d4.\n", acl=(REPO_B,), **changes):
    text = f"---\nid: {doc_id}\n---\n{body}"
    base = NormalizedDoc(
        doc_id=doc_id,
        source="fixture",
        kind="spec",
        title="Bí mật",
        body=body,
        content=text,
        acl=acl,
        project_id="CyberOS",
        status="APPROVED",
        revision=source_revision(doc_id, text, {}),
    )
    return replace(base, **changes)


def test_sdd_file_is_a_public_normalized_doc():
    d = normalized_from_path(MOCK[0])
    assert (d.doc_id, d.source, d.acl) == ("SPC-1", "sdd-file", (PUBLIC,))
    assert d.content == MOCK[0].read_text(encoding="utf-8")
    assert not d.body.startswith("---")


def test_bad_doc_id_rejected():
    with pytest.raises(ValueError, match="doc id"):
        doc(doc_id="org/repo:a.md")


async def test_reingest_through_normalized_adds_nothing(stores):
    vectors, documents = stores
    embedder = FakeEmbedder()
    first = await ingest_documents(MOCK, embedder=embedder, vectors=vectors, documents=documents, observed_at=T1)
    batches = list(embedder.batches)

    again = await ingest_normalized(
        [normalized_from_path(p) for p in MOCK], embedder=embedder, vectors=vectors, documents=documents, observed_at=T2
    )

    assert first.added > 0
    assert (again.added, again.closed, again.acl_changed, again.deleted) == (0, 0, 0, 0)
    assert embedder.batches == batches


async def test_restricted_doc_is_written_with_its_acl(stores):
    vectors, documents = stores
    await ingest_normalized([doc()], embedder=FakeEmbedder(), vectors=vectors, documents=documents, observed_at=T1)

    assert await documents.get("GH-repo-b-1", access=Access.of({PUBLIC})) is None
    stored = await documents.get("GH-repo-b-1", access=Access.of({REPO_B}))
    assert (stored.acl, stored.source, stored.title) == ((REPO_B,), "fixture", "Bí mật")


async def test_acl_only_change_embeds_nothing(stores):
    vectors, documents = stores
    embedder = FakeEmbedder()
    await ingest_normalized(
        [doc(acl=(PUBLIC,))], embedder=embedder, vectors=vectors, documents=documents, observed_at=T1
    )
    batches = list(embedder.batches)

    report = await ingest_normalized([doc()], embedder=embedder, vectors=vectors, documents=documents, observed_at=T2)

    assert (report.added, report.closed, report.acl_changed) == (0, 0, 1)
    assert embedder.batches == batches
    assert await vectors.search([1.0, 1.0, 0.5, 0.25], 5, access=Access.of({PUBLIC})) == []
    assert await documents.get("GH-repo-b-1", access=Access.of({PUBLIC})) is None


async def test_deleted_doc_closes_and_removes(stores):
    vectors, documents = stores
    await ingest_normalized([doc()], embedder=FakeEmbedder(), vectors=vectors, documents=documents, observed_at=T1)

    report = await ingest_normalized(
        [doc(deleted=True)], embedder=FakeEmbedder(), vectors=vectors, documents=documents, observed_at=T3
    )

    assert (report.deleted, report.closed) == (1, 1)
    assert await vectors.known_chunk_keys("GH-repo-b-1") == set()
    assert await documents.get("GH-repo-b-1", access=Access.everything()) is None
    assert await vectors.search([1.0, 1.0, 0.5, 0.25], 5, access=Access.everything()) == []


async def test_a_document_belongs_to_its_source(stores, tmp_path):
    # an SDD file claiming a connector document's id would move its whole history to {public}
    vectors, documents = stores
    await ingest_normalized([doc()], embedder=FakeEmbedder(), vectors=vectors, documents=documents, observed_at=T1)
    impostor = tmp_path / "x.md"
    impostor.write_text("---\nid: GH-repo-b-1\n---\n# 1. Mục\nNội dung công khai.\n", encoding="utf-8")

    with pytest.raises(SourceConflictError, match="GH-repo-b-1"):
        await ingest_documents(
            [impostor], embedder=FakeEmbedder(), vectors=vectors, documents=documents, observed_at=T2
        )

    assert await documents.get("GH-repo-b-1", access=Access.of({PUBLIC})) is None
    assert await vectors.search([1.0, 1.0, 0.5, 0.25], 5, access=Access.of({PUBLIC})) == []
