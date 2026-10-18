"""The graph store contract (PoC-A2, #297): revisions, provenance and validity, whatever the backend.

Each test's ids carry its `tag`, so on the shared dev Neo4j it never touches other data.
"""

import asyncio
from datetime import timedelta

from cyberos_ai.services.graph_models import Edge, GraphExtraction, Node
from cyberos_ai.services.provenance import SourceRevision
from tests.contract.conftest import T1, T2, T3


def graph(tag: str, feature: str, spec: str) -> GraphExtraction:
    return GraphExtraction(
        nodes=[
            Node(id=f"spec:{spec}", label="Spec"),
            Node(id=f"feature:{tag}_{feature}", label="Feature"),
            Node(id=f"db_table:{tag}_users", label="Database_Table"),
        ],
        edges=[
            Edge(source_id=f"spec:{spec}", target_id=f"feature:{tag}_{feature}", relation_type="DEFINES"),
            Edge(source_id=f"feature:{tag}_{feature}", target_id=f"db_table:{tag}_users", relation_type="MODIFIES"),
        ],
    )


async def apply(store, tag, extraction=None, *, source="SPC-1", key="k1", removed=(), kept=(), at=T1):
    """One revision of the source `<tag>-<source>`: `extraction` stated under `key` (if given), `removed` retracted."""
    added = {key: extraction} if extraction is not None else {}
    revision = SourceRevision(f"{tag}-{source}", "1", "hash")
    return await store.apply_revision(revision, added=added, removed=set(removed), kept=set(kept), observed_at=at)


def modifies(tag, feature="login") -> tuple[str, str, str]:
    """The (src, type, dst) of a feature's MODIFIES relation to the users table."""
    return f"feature:{tag}_{feature}", "MODIFIES", f"db_table:{tag}_users"


async def test_applying_the_same_chunk_twice_creates_nothing_new(graph_store, graph_probe, tag):
    extraction = graph(tag, "login", f"{tag}_spc_1")

    first = await apply(graph_store, tag, extraction)
    again = await apply(graph_store, tag, extraction, at=T2)

    assert (first.opened, again.opened) == (2, 0)
    assert await graph_probe.counts(tag) == (3, 2)  # spec, feature, table; DEFINES and MODIFIES


async def test_features_of_different_specs_share_one_table_node(graph_store, graph_probe, tag):
    for spec, feature in (("SPC-1", "login"), ("SPC-2", "checkout"), ("SPC-3", "register")):
        await apply(graph_store, tag, graph(tag, feature, f"{tag}_{spec.lower().replace('-', '_')}"), source=spec)

    for feature in ("login", "checkout", "register"):
        assert await graph_probe.intervals(*modifies(tag, feature)) == [(T1, None)]
    assert await graph_probe.counts(tag) == (7, 6)  # 3 specs, 3 features and one shared table
    assert await graph_probe.node_spec_ids(f"db_table:{tag}_users") == [f"{tag}-SPC-1", f"{tag}-SPC-2", f"{tag}-SPC-3"]


async def test_relationships_record_the_specs_that_state_them(graph_store, graph_probe, tag):
    extraction = graph(tag, "login", f"{tag}_spc_1")

    await apply(graph_store, tag, extraction)
    await apply(graph_store, tag, extraction, source="SPC-5", key="k9")

    assert await graph_probe.relation_spec_ids(*modifies(tag)) == [f"{tag}-SPC-1", f"{tag}-SPC-5"]
    assert await graph_probe.relation_asserted_by(*modifies(tag)) == [f"{tag}-SPC-1#k1", f"{tag}-SPC-5#k9"]


async def test_a_removed_chunk_closes_the_relationships_only_it_stated(graph_store, graph_probe, tag):
    extraction = graph(tag, "login", f"{tag}_spc_1")
    await apply(graph_store, tag, extraction, key="k1")
    await apply(graph_store, tag, extraction, source="SPC-5", key="k9")

    still_stated = await apply(graph_store, tag, removed={"k1"}, at=T2)
    gone = await apply(graph_store, tag, source="SPC-5", removed={"k9"}, at=T3)

    assert (still_stated.closed, gone.closed) == (0, 2)
    assert await graph_probe.intervals(*modifies(tag)) == [(T1, T3)]
    feature = f"feature:{tag}_login"
    assert await graph_probe.node_spec_ids(feature) == []  # closed at T3
    # who stated it last, kept for questions about the past
    assert await graph_probe.node_spec_ids(feature, as_of=T3 - timedelta(microseconds=1)) == [f"{tag}-SPC-5"]


async def test_a_fact_stated_again_after_it_closed_opens_a_new_interval(graph_store, graph_probe, tag):
    extraction = graph(tag, "login", f"{tag}_spc_1")
    await apply(graph_store, tag, extraction, key="k1", at=T1)
    await apply(graph_store, tag, removed={"k1"}, at=T2)

    reopened = await apply(graph_store, tag, extraction, key="k2", at=T3)

    assert reopened.opened == 2
    assert await graph_probe.intervals(*modifies(tag)) == [(T1, T2), (T3, None)]


async def test_a_fact_moved_to_another_chunk_in_one_revision_stays_open(graph_store, graph_probe, tag):
    extraction = graph(tag, "login", f"{tag}_spc_1")
    await apply(graph_store, tag, extraction, key="k1", at=T1)

    result = await graph_store.apply_revision(
        SourceRevision(f"{tag}-SPC-1", "2", "hash2"),
        added={"k2": extraction},
        removed={"k1"},
        kept=set(),
        observed_at=T2,
    )

    assert (result.opened, result.closed) == (0, 0)
    assert await graph_probe.intervals(*modifies(tag)) == [(T1, None)]


async def test_the_source_remembers_the_chunk_keys_it_holds(graph_store, tag):
    await apply(graph_store, tag, graph(tag, "login", f"{tag}_spc_1"), key="k1")
    await apply(graph_store, tag, graph(tag, "logout", f"{tag}_spc_1"), key="k2", kept={"k1"}, at=T2)
    await apply(graph_store, tag, removed={"k1"}, kept={"k2"}, at=T3)

    assert await graph_store.known_chunk_keys(f"{tag}-SPC-1") == {"k2"}
    assert await graph_store.known_chunk_keys(f"{tag}-SPC-404") == set()


async def test_two_concurrent_revisions_of_one_source_leave_one_open_row_per_key(
    graph_store, graph_probe, tag, request
):
    extraction = graph(tag, "login", f"{tag}_spc_1")

    await asyncio.gather(
        apply(graph_store, tag, extraction, key="k1", at=T1),
        apply(graph_store, tag, extraction, key="k1", at=T1 + timedelta(seconds=1)),
    )

    assert await graph_probe.relation_asserted_by(*modifies(tag)) == [f"{tag}-SPC-1#k1"]
    [(start, end)] = await graph_probe.intervals(*modifies(tag))  # whichever run took the lock first opened it
    assert start in (T1, T1 + timedelta(seconds=1)) and end is None
    assert await graph_store.known_chunk_keys(f"{tag}-SPC-1") == {"k1"}
