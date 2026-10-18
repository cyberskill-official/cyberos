import numpy as np

from scripts.poc_scale_bench import percentiles, queries, recall_at_k, revise, synthetic_corpus


def keys(corpus) -> set[str]:
    return {c.key for chunks in corpus.sources.values() for c in chunks}


def test_the_corpus_is_the_same_for_the_same_seed():
    a, b, c = synthetic_corpus(100, seed=7), synthetic_corpus(100, seed=7), synthetic_corpus(100, seed=8)

    assert keys(a) == keys(b) and len(keys(a)) == 100
    assert np.array_equal(a.vectors, b.vectors)
    assert not np.array_equal(a.vectors, c.vectors)
    assert {len(chunks) for chunks in a.sources.values()} == {25}
    chunk = a.sources[next(iter(a.sources))][0]
    assert len(chunk.entities) == 3 and len(chunk.relations) == 2
    assert len(a.entities) == 50


def test_a_query_is_nearest_to_a_chunk_of_its_own_source():
    corpus = synthetic_corpus(300)
    rows = [(source, c.row) for source, chunks in corpus.sources.items() for c in chunks]
    matrix = corpus.vectors[[row for _, row in rows]]

    asked = queries(corpus, 50, seed=3)
    own = sum(rows[int(np.argmax(matrix @ q.vector))][0] == q.source for q in asked)

    assert own >= 45


def test_a_revision_changes_ten_percent_of_the_chunks():
    corpus = synthetic_corpus(500)

    revised = revise(corpus, 0.10, seed=1)

    assert len(keys(revised) - keys(corpus)) == 50
    assert {s: len(c) for s, c in revised.sources.items()} == {s: len(c) for s, c in corpus.sources.items()}
    assert len(revised.vectors) == len(corpus.vectors) + 50


def test_recall_counts_the_exact_hits_found():
    assert recall_at_k(["a", "b", "x"], ["a", "b", "c"]) == 2 / 3
    assert recall_at_k([], []) == 1.0


def test_percentiles_of_a_known_list():
    assert percentiles([float(i) for i in range(1, 101)]) == {"p50_ms": 50.5, "p95_ms": 95.0}
