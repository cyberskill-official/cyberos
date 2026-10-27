"""Document ACLs in the vector and document stores (PoC-B, #297): every read states who reads, Postgres filters on it.

Qdrant + Neo4j hold public documents only: they refuse any other ACL, and a reader without `public` sees nothing.
"""

import pytest

from cyberos_ai.core.access import PUBLIC, Access
from cyberos_ai.services.chunking import SpecChunk
from cyberos_ai.services.memory_ports import EmbeddedChunk
from cyberos_ai.services.provenance import SourceRevision
from tests.contract.conftest import T1, T2

REPO_B = "github_repo:mock/repo-b"
ANY = [1.0, 1.0, 0.5, 0.25]
EVERYONE = Access.everything()
OUTSIDER = Access.of({PUBLIC, "user:u2"})
MEMBER = Access.of({PUBLIC, "user:u1", REPO_B})


def chunk(spec_id: str, text: str, index: int = 0) -> EmbeddedChunk:
    return EmbeddedChunk(
        f"key-{index}",
        SpecChunk(spec_id=spec_id, headings=["# 1"], content=text, chunk_index=index),
        [1.0, 1.0, 0.5, 0.25],
    )


async def write(store, spec_id, texts, acl, at=T1, revision="1"):
    return await store.apply_revision(
        SourceRevision(spec_id, revision, f"hash-{revision}"),
        added=[chunk(spec_id, t, i) for i, t in enumerate(texts)],
        removed=set(),
        observed_at=at,
        acl=acl,
    )


async def test_search_requires_access(vector_store):
    with pytest.raises(TypeError):
        await vector_store.search(ANY, 5)


async def test_document_reads_require_access(document_store):
    with pytest.raises(TypeError):
        await document_store.get("SPC-1")
    with pytest.raises(TypeError):
        await document_store.all()


async def test_public_chunk_visible_to_any_reader_with_public(vector_store):
    await write(vector_store, "SPC-1", ["đặt hàng"], [PUBLIC])
    assert [h.content for h in await vector_store.search(ANY, 5, access=OUTSIDER)] == ["đặt hàng"]


async def test_restricted_chunk_hidden(postgres_vector_store):
    await write(postgres_vector_store, "GH-repo-b-1", ["bí mật CANARY-7f3a9c2e51d4"], [REPO_B])
    await write(postgres_vector_store, "SPC-1", ["đặt hàng"], [PUBLIC])

    assert [h.spec_id for h in await postgres_vector_store.search(ANY, 5, access=OUTSIDER)] == ["SPC-1"]
    assert {h.spec_id for h in await postgres_vector_store.search(ANY, 5, access=MEMBER)} == {"SPC-1", "GH-repo-b-1"}
    assert await postgres_vector_store.search_fts("CANARY", 5, access=OUTSIDER) == []
    assert [h.spec_id for h in await postgres_vector_store.search_fts("CANARY", 5, access=MEMBER)] == ["GH-repo-b-1"]


async def test_empty_acl_visible_to_nobody(postgres_vector_store):
    await write(postgres_vector_store, "GH-x-1", ["không ai đọc"], [])
    assert await postgres_vector_store.search(ANY, 5, access=MEMBER) == []
    assert len(await postgres_vector_store.search(ANY, 5, access=EVERYONE)) == 1


async def test_acl_change_updates_closed_rows_too(postgres_vector_store, pg_pool, pg_schema):
    await write(postgres_vector_store, "GH-repo-b-1", ["v1"], [PUBLIC])
    await postgres_vector_store.apply_revision(
        SourceRevision("GH-repo-b-1", "2", "hash-2"),
        added=[chunk("GH-repo-b-1", "v2", 1)],
        removed={"key-0"},
        observed_at=T2,
        acl=[PUBLIC],
    )

    result = await postgres_vector_store.apply_revision(
        SourceRevision("GH-repo-b-1", "3", "hash-3"), added=[], removed=set(), observed_at=T2, acl=[REPO_B]
    )

    assert (result.added, result.closed, result.acl_changed) == (0, 0, True)
    stale = await pg_pool.fetchval(
        f"SELECT count(*) FROM {pg_schema}.chunks WHERE spec_id = 'GH-repo-b-1' AND acl_principals <> $1::text[]",
        [REPO_B],
    )
    assert stale == 0
    assert await postgres_vector_store.search(ANY, 5, as_of=T1, access=OUTSIDER) == []  # the past is restricted too


async def test_same_acl_is_not_a_change(postgres_vector_store):
    await write(postgres_vector_store, "SPC-1", ["a"], [PUBLIC])
    result = await write(postgres_vector_store, "SPC-1", [], [PUBLIC], revision="2")
    assert result.acl_changed is False


async def test_document_get_hidden_returns_none(postgres_document_store):
    await postgres_document_store.put("GH-repo-b-1", title="Bí mật", content="CANARY", acl=[REPO_B])
    assert await postgres_document_store.get("GH-repo-b-1", access=OUTSIDER) is None
    assert (await postgres_document_store.get("GH-repo-b-1", access=MEMBER)).acl == (REPO_B,)


async def test_all_filters_hidden_documents(postgres_document_store):
    await postgres_document_store.put("SPC-1", title="Đặt hàng", content="a", acl=[PUBLIC])
    await postgres_document_store.put("GH-repo-b-1", title="Bí mật", content="b", acl=[REPO_B])
    assert [d.spec_id for d in await postgres_document_store.all(access=OUTSIDER)] == ["SPC-1"]
    assert len(await postgres_document_store.all(access=EVERYONE)) == 2


async def test_visible_ids(document_store):
    await document_store.put("SPC-1", title="Đặt hàng", content="a", acl=[PUBLIC])
    assert await document_store.visible_ids(["SPC-1", "SPC-404"], access=OUTSIDER) == {"SPC-1"}


async def test_visible_ids_hides_restricted(postgres_document_store):
    await postgres_document_store.put("GH-repo-b-1", title="Bí mật", content="b", acl=[REPO_B])
    assert await postgres_document_store.visible_ids(["GH-repo-b-1"], access=OUTSIDER) == set()
    assert await postgres_document_store.visible_ids(["GH-repo-b-1"], access=MEMBER) == {"GH-repo-b-1"}


async def test_document_keeps_source_and_url(postgres_document_store):
    await postgres_document_store.put(
        "GH-repo-a-1", title="A", content="a", acl=[PUBLIC], source="fixture", url="https://example.invalid/a"
    )
    doc = await postgres_document_store.get("GH-repo-a-1", access=EVERYONE)
    assert (doc.source, doc.url) == ("fixture", "https://example.invalid/a")


async def test_qdrant_rejects_restricted_acl(qdrant_vector_store, qdrant_document_store):
    with pytest.raises(ValueError, match="MEMORY_BACKEND=postgres"):
        await write(qdrant_vector_store, "GH-repo-b-1", ["x"], [REPO_B])
    with pytest.raises(ValueError, match="MEMORY_BACKEND=postgres"):
        await qdrant_document_store.put("GH-repo-b-1", title="x", content="x", acl=[REPO_B])


async def test_qdrant_reader_without_public_sees_nothing(qdrant_vector_store, qdrant_document_store):
    await write(qdrant_vector_store, "SPC-1", ["a"], [PUBLIC])
    await qdrant_document_store.put("SPC-1", title="a", content="a", acl=[PUBLIC])
    nobody = Access.of({"user:u9"})
    assert await qdrant_vector_store.search(ANY, 5, access=nobody) == []
    assert await qdrant_document_store.get("SPC-1", access=nobody) is None
    assert await qdrant_document_store.all(access=nobody) == []
