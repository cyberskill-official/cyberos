from cyberos_ai.services.chunking import SpecChunk
from cyberos_ai.services.graph_ingestion import ingest_graph
from cyberos_ai.services.graph_models import GraphExtraction, Node


def chunk(spec_id: str, index: int) -> SpecChunk:
    return SpecChunk(spec_id=spec_id, headings=[], content=f"{spec_id} part {index}", chunk_index=index)


class FakeExtractor:
    """Returns a one-node graph, or None (a skipped chunk) for the contents listed in `invalid`."""

    def __init__(self, invalid=()):
        self.invalid = set(invalid)

    async def extract(self, c: SpecChunk):
        if c.content in self.invalid:
            return None
        return GraphExtraction(nodes=[Node(id=f"feature:f{c.chunk_index}", label="Feature")], edges=[])


class FakeStore:
    def __init__(self):
        self.upserts = []

    async def upsert(self, graph, *, spec_id):
        self.upserts.append((spec_id, [n.id for n in graph.nodes]))


async def test_each_extracted_chunk_is_stored_under_its_spec():
    store = FakeStore()

    report = await ingest_graph([chunk("SPC-1", 0), chunk("SPC-2", 1)], extractor=FakeExtractor(), store=store)

    assert sorted(store.upserts) == [("SPC-1", ["feature:f0"]), ("SPC-2", ["feature:f1"])]
    assert (report.chunks, report.stored, report.skipped) == (2, 2, 0)


async def test_a_skipped_chunk_is_counted_and_the_run_goes_on():
    store = FakeStore()
    chunks = [chunk("SPC-1", 0), chunk("SPC-1", 1), chunk("SPC-1", 2)]

    report = await ingest_graph(chunks, extractor=FakeExtractor(invalid={"SPC-1 part 1"}), store=store)

    assert sorted(spec for spec, _ in store.upserts) == ["SPC-1", "SPC-1"]
    assert (report.chunks, report.stored, report.skipped) == (3, 2, 1)
