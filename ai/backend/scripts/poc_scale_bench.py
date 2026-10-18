"""PoC-A2 (#297), spec 8.2: the memory stores at scale, on synthetic revisions, without any model.

N chunks in sources of 25, each chunk with 3 entities and 2 relations from a shared pool, and clustered unit vectors (a
random centroid per source plus Gaussian noise): uniform vectors in 1024 dimensions are nearly orthogonal, which would
make HNSW recall meaningless. At fixed times T1..T4, on each backend: rev1, rev2 and rev3 (10% of the chunks changed
each), then 1% of the sources deleted. Timed: every apply_revision and delete_source, search now and at T1 (200 queries,
k = 15, recall against the exact answer of a sequential scan in the Postgres schema bench_truth), neighbourhoods now and
at T1 (200 term sets), and the disk each store uses. The Neo4j graph numbers are PoC-A's Cypher as written (one
interval per relationship, retractions scan every relationship); a Neo4j stage over 60 minutes stops the Neo4j side.

WIPES the dev stores of the backends it runs (local hosts only) and ingests mock_data again at the end, with the local
models (pass --no-restore when another run follows). Usage, from ai/backend, with the dev stack and Ollama running:
  uv run --env-file ../.env python -m scripts.poc_scale_bench --chunks 10000 --backend both --wipe \\
    [--out ../evidence/poc-a2/scale-10000.json] [--no-restore]
"""

import argparse
import asyncio
import json
import logging
import statistics
import subprocess
import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field, replace
from datetime import UTC, datetime, timedelta
from pathlib import Path

import numpy as np

from cyberos_ai.bootstrap import services
from cyberos_ai.core.config import get_settings
from cyberos_ai.infrastructure.postgres.pg_graph_store import like_patterns, neighborhoods_sql
from cyberos_ai.infrastructure.postgres.pg_vector_store import EF_SEARCH, SEARCH_SETTINGS, PgVectorStore, search_sql
from cyberos_ai.infrastructure.postgres.pool import create_pool
from cyberos_ai.services.chunking import SpecChunk
from cyberos_ai.services.graph_models import ID_PREFIX, Edge, GraphExtraction, Node
from cyberos_ai.services.memory_ports import EmbeddedChunk
from cyberos_ai.services.provenance import SourceRevision
from scripts.poc_latency import percentile
from scripts.poc_temporal_eval import admin_of, require_local, restore_mock_data

log = logging.getLogger("poc_scale_bench")

CHUNKS_PER_SOURCE = 25
NOISE = 0.05  # per dimension
K = 15
QUERIES = 200
NEO4J_STAGE_BUDGET_S = 3600
T1 = datetime(2026, 1, 1, tzinfo=UTC)
T2, T3, T4 = (T1 + timedelta(days=d) for d in (1, 2, 3))
LABELS = list(ID_PREFIX)
_SHORT = {"Spec": "spec", "Feature": "feat", "Database_Table": "tbl", "API_Endpoint": "api", "Role": "role"}
_RELATIONS = ["DEFINES", "CALLS", "MODIFIES", "DEPENDS_ON"]
NEO4J_LABEL = "PoC-A Cypher as written, untuned (one-interval model)"
TRUTH_SCHEMA = "bench_truth"


@dataclass(frozen=True)
class Chunk:
    key: str
    index: int  # position in its source
    content: str
    row: int  # its vector in Corpus.vectors
    entities: tuple[str, ...]
    relations: tuple[tuple[str, str, str], ...]  # (src id, type, dst id)


@dataclass
class Corpus:
    vectors: np.ndarray  # one unit row per chunk version ever made, float32
    centroids: dict[str, np.ndarray]
    sources: dict[str, list[Chunk]]  # the current chunks of every source
    entities: list[str]  # the shared pool of entity ids
    generation: int = 0


@dataclass(frozen=True)
class Query:
    source: str  # the source of the chunk it was drawn from
    vector: np.ndarray


def _unit(m: np.ndarray) -> np.ndarray:
    return (m / np.linalg.norm(m, axis=-1, keepdims=True)).astype(np.float32)


def _label(entity_id: str) -> str:
    prefix = entity_id.split(":", 1)[0]
    return next(label for label, p in ID_PREFIX.items() if p == prefix)


def _chunk(corpus: Corpus, rng: np.random.Generator, source: str, index: int, row: int, n: int) -> Chunk:
    picked = [corpus.entities[i] for i in rng.choice(len(corpus.entities), size=3, replace=False)]
    types = rng.choice(_RELATIONS, size=2)
    return Chunk(
        key=f"g{corpus.generation}-{n:07d}",
        index=index,
        content=f"{source} section {index}, version {corpus.generation}",
        row=row,
        entities=tuple(picked),
        relations=((picked[0], str(types[0]), picked[1]), (picked[1], str(types[1]), picked[2])),
    )


def synthetic_corpus(chunks: int, seed: int = 7, dimensions: int = 1024) -> Corpus:
    rng = np.random.default_rng(seed)
    names = [f"BENCH-{i:05d}" for i in range(-(-chunks // CHUNKS_PER_SOURCE))]
    centroids = dict(zip(names, _unit(rng.standard_normal((len(names), dimensions))), strict=True))
    owner = [names[i // CHUNKS_PER_SOURCE] for i in range(chunks)]
    vectors = _unit(np.stack([centroids[s] for s in owner]) + rng.normal(0, NOISE, (chunks, dimensions)))
    pool = max(3, chunks // 2)
    entities = [f"{ID_PREFIX[label]}:{_SHORT[label]}_{i:06d}" for i, label in ((i, LABELS[i % 5]) for i in range(pool))]
    corpus = Corpus(vectors=vectors, centroids=centroids, sources={s: [] for s in names}, entities=entities)
    for i, source in enumerate(owner):
        corpus.sources[source].append(_chunk(corpus, rng, source, len(corpus.sources[source]), i, i))
    return corpus


def revise(corpus: Corpus, fraction: float = 0.10, seed: int = 1) -> Corpus:
    """A new revision: `fraction` of the chunks get a new key, content, vector, entities and relations."""
    rng = np.random.default_rng(seed)
    slots = [(s, i) for s, chunks in corpus.sources.items() for i in range(len(chunks))]
    changed = sorted(rng.choice(len(slots), size=round(fraction * len(slots)), replace=False))
    owners = [slots[c][0] for c in changed]
    noise = rng.normal(0, NOISE, (len(owners), corpus.vectors.shape[1]))
    fresh = _unit(np.stack([corpus.centroids[s] for s in owners]) + noise)
    revised = replace(
        corpus,
        vectors=np.vstack([corpus.vectors, fresh]),
        sources={s: list(chunks) for s, chunks in corpus.sources.items()},
        generation=corpus.generation + 1,
    )
    for n, c in enumerate(changed):
        source, index = slots[c]
        revised.sources[source][index] = _chunk(revised, rng, source, index, len(corpus.vectors) + n, n)
    return revised


def queries(corpus: Corpus, n: int, seed: int) -> list[Query]:
    """Perturbed copies of randomly drawn current chunks."""
    rng = np.random.default_rng(seed)
    current = [(s, c.row) for s, chunks in corpus.sources.items() for c in chunks]
    drawn = [current[i] for i in rng.integers(len(current), size=n)]
    rows = corpus.vectors[[row for _, row in drawn]]
    noisy = _unit(rows + rng.normal(0, NOISE, rows.shape))
    return [Query(source, vector) for (source, _), vector in zip(drawn, noisy, strict=True)]


def recall_at_k(found: list, exact: list, k: int = K) -> float:
    wanted = set(exact[:k])
    return len(set(found[:k]) & wanted) / len(wanted) if wanted else 1.0


def percentiles(ms: list[float]) -> dict:
    return {"p50_ms": round(statistics.median(ms), 1), "p95_ms": round(percentile(ms, 0.95), 1)}


def _extraction(chunk: Chunk) -> GraphExtraction:
    return GraphExtraction(
        nodes=[Node(id=e, label=_label(e)) for e in chunk.entities],
        edges=[Edge(source_id=a, target_id=b, relation_type=t) for a, t, b in chunk.relations],
    )


@dataclass
class Change:
    source: SourceRevision
    added: list[Chunk]
    removed: set[str]
    kept: set[str]


def changes(before: Corpus | None, after: Corpus, revision: str) -> list[Change]:
    """Per source, what a revision adds and removes; unchanged sources are left out, as ingestion leaves them."""
    found = []
    for source, chunks in after.sources.items():
        old = {c.key for c in before.sources.get(source, [])} if before else set()
        new = {c.key: c for c in chunks}
        added = [c for k, c in new.items() if k not in old]
        removed = old - new.keys()
        if added or removed:
            found.append(Change(SourceRevision(source, revision, f"hash-{revision}"), added, removed, old & new.keys()))
    return found


@dataclass
class Timed:
    """The time of each store call; the total is their sum, so building inputs is never counted."""

    ms: list[float] = field(default_factory=list)

    async def run(self, work: Awaitable):
        t = time.perf_counter()
        result = await work
        self.ms.append((time.perf_counter() - t) * 1000)
        return result

    def summary(self) -> dict:
        if not self.ms:
            return {"calls": 0}
        return {"calls": len(self.ms), "total_s": round(sum(self.ms) / 1000, 1), **percentiles(self.ms)}


async def vector_stage(store, corpus: Corpus, todo: list[Change], at: datetime) -> dict:
    timed = Timed()
    for change in todo:
        added = [
            EmbeddedChunk(
                c.key,
                SpecChunk(
                    spec_id=change.source.source_id, headings=[f"# {c.index}."], content=c.content, chunk_index=c.index
                ),
                corpus.vectors[c.row].tolist(),
            )
            for c in change.added
        ]
        await timed.run(store.apply_revision(change.source, added=added, removed=change.removed, observed_at=at))
    return timed.summary()


async def graph_stage(store, todo: list[Change], at: datetime) -> dict:
    timed = Timed()
    for change in todo:
        added = {c.key: _extraction(c) for c in change.added}
        await timed.run(
            store.apply_revision(change.source, added=added, removed=change.removed, kept=change.kept, observed_at=at)
        )
    return timed.summary()


async def delete_stage(work: Callable[[str], Awaitable], deleted: list[str]) -> dict:
    timed = Timed()
    for source in deleted:
        await timed.run(work(source))
    return timed.summary()


async def budgeted(stage: Awaitable[dict], name: str, n: int) -> tuple[dict | None, str | None]:
    try:
        return await asyncio.wait_for(stage, NEO4J_STAGE_BUDGET_S), None
    except TimeoutError:
        return None, f"{name} over {NEO4J_STAGE_BUDGET_S // 60} min at N={n}"


async def exact_hits(truth_pool, vector: np.ndarray, as_of: datetime | None) -> list[tuple]:
    valid = "valid_to IS NULL" if as_of is None else "valid_from <= $3 AND (valid_to IS NULL OR valid_to > $3)"
    args = (vector, K) if as_of is None else (vector, K, as_of)
    async with truth_pool.acquire() as connection, connection.transaction():
        await connection.execute("SET LOCAL enable_indexscan = off")  # a sequential scan: the exact answer
        rows = await connection.fetch(
            f"SELECT spec_id, chunk_key, valid_from FROM {TRUTH_SCHEMA}.chunks WHERE {valid} "
            "ORDER BY embedding <=> $1::vector LIMIT $2",
            *args,
        )
    return [(r["spec_id"], r["chunk_key"], r["valid_from"]) for r in rows]


async def search_side(store, truth_pool, asked: list[Query], as_of: datetime | None) -> dict:
    timed, recalls = Timed(), []
    for q in asked:
        vector = q.vector.tolist()
        hits = await timed.run(store.search(vector, K, as_of))
        exact = await exact_hits(truth_pool, q.vector, as_of)
        recalls.append(recall_at_k([(h.spec_id, h.chunk_key, h.valid_from) for h in hits], exact))
    return {**timed.summary(), "recall_at_15": round(statistics.mean(recalls), 4), "min_recall": round(min(recalls), 4)}


async def neighborhood_side(store, term_sets: list[list[str]], as_of: datetime | None) -> dict:
    timed, sizes = Timed(), []
    for terms in term_sets:
        sizes.append(len(await timed.run(store.neighborhoods(terms, limit=10, as_of=as_of))))
    return {**timed.summary(), "mean_facts": round(statistics.mean(sizes), 2)}


def term_sets(corpus: Corpus, n: int, seed: int) -> list[list[str]]:
    """Two terms each: an entity name without its last digit, so a term matches up to ten entities."""
    rng = np.random.default_rng(seed)
    names = [e.split(":", 1)[1] for e in corpus.entities]
    return [[names[i][:-1] for i in rng.integers(len(names), size=2)] for _ in range(n)]


async def explain(stores, settings, vector: np.ndarray, terms: list[str]) -> dict:
    table = f"{settings.postgres_schema}.chunks"
    async with stores.pg.acquire() as connection, connection.transaction():
        await connection.execute(SEARCH_SETTINGS)
        search_plan = await connection.fetch(
            "EXPLAIN (ANALYZE, BUFFERS) " + search_sql(table, at_time=True), vector, K, T1
        )
    neighborhoods_plan = await stores.pg.fetch(
        "EXPLAIN (ANALYZE, BUFFERS) " + neighborhoods_sql(settings.postgres_schema, at_time=False),
        like_patterns(terms),
        10,
    )
    search_text = "\n".join(r[0] for r in search_plan)
    neighborhoods_text = "\n".join(r[0] for r in neighborhoods_plan)
    return {
        "search_uses_hnsw": "chunks_embedding" in search_text,
        "neighborhoods_use_trigram": "entities_name_trgm" in neighborhoods_text,
        "search": search_text,
        "neighborhoods": neighborhoods_text,
    }


async def postgres_disk(pool, schema: str) -> dict:
    rows = await pool.fetch(
        "SELECT c.relname, pg_total_relation_size(c.oid) AS bytes FROM pg_class c "
        "JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = $1 AND c.relkind = 'r' ORDER BY 1",
        schema,
    )
    tables = {r["relname"]: r["bytes"] for r in rows}
    return {"tables_bytes": tables, "total_mb": round(sum(tables.values()) / 2**20, 1)}


def volume_sizes(*names: str) -> dict:
    """Docker volume sizes as `docker system df -v` reports them (WAL and logs included)."""
    try:
        out = subprocess.run(
            ["docker", "system", "df", "-v", "--format", "{{json .Volumes}}"],
            capture_output=True,
            text=True,
            timeout=120,
            env={"DOCKER_CONFIG": "/tmp/docker-nocreds", "PATH": "/usr/local/bin:/usr/bin:/bin:/opt/homebrew/bin"},
            check=True,
        ).stdout
        sizes = {v["Name"]: v["Size"] for v in json.loads(out)}
        return {n: sizes.get(n, "unknown") for n in names}
    except (OSError, subprocess.SubprocessError, ValueError) as exc:
        return {n: f"unavailable: {type(exc).__name__}" for n in names}


async def wait_for_qdrant_index(stores, settings, timeout_s: float = 600) -> dict:
    """Qdrant indexes in the background: searches are measured once the collection is green, as in production."""
    started = time.perf_counter()
    while True:
        info = await stores.qdrant.get_collection(settings.qdrant_collection)
        if info.status.value == "green" or time.perf_counter() - started > timeout_s:
            return {
                "status": info.status.value,
                "waited_s": round(time.perf_counter() - started, 1),
                "hnsw_m": info.config.hnsw_config.m,
                "hnsw_ef_construct": info.config.hnsw_config.ef_construct,
                "search_ef": "unset in the query: Qdrant searches with ef = ef_construct",
            }
        await asyncio.sleep(2)


async def run_backend(backend: str, base: dict, truth_pool, n: int, restore: bool) -> dict:
    settings = get_settings().model_copy(update={"memory_backend": backend})
    require_local(settings)
    result: dict = {"stages": {}}
    async with services(settings) as s:
        stores = s.stores
        await admin_of(stores, settings).wipe()
        neo4j = backend == "qdrant-neo4j"
        skipped = None
        try:
            previous = None
            for name, corpus, at in base["revisions"]:
                todo = changes(previous, corpus, name)
                stage = {"sources": len(todo), "vector": await vector_stage(stores.vectors, corpus, todo, at)}
                if neo4j and skipped is None:
                    stage["graph"], skipped = await budgeted(graph_stage(stores.graph, todo, at), name, n)
                elif not neo4j:
                    stage["graph"] = await graph_stage(stores.graph, todo, at)
                result["stages"][name] = stage
                previous = corpus
                log.info("%s %s: %s", backend, name, stage)
            deleted = base["deleted"]
            stage = {"sources": len(deleted), "vector": await delete_stage(stores.vectors.delete_source, deleted)}
            graph_delete = delete_stage(lambda src: stores.graph.delete_source(src, observed_at=T4), deleted)
            if neo4j and skipped is None:
                stage["graph"], skipped = await budgeted(graph_delete, "delete", n)
            elif not neo4j:
                stage["graph"] = await graph_delete
            result["stages"]["delete"] = stage
            log.info("%s delete: %s", backend, stage)

            if neo4j:
                result["qdrant_index"] = await wait_for_qdrant_index(stores, settings)
                result["neo4j_graph"] = NEO4J_LABEL
                result["neo4j_skipped"] = skipped
            else:
                # fresh statistics for the planner; Qdrant was given its indexing time above
                tables = ("chunks", "entities", "relations", "entity_assertions", "relation_assertions")
                await stores.pg.execute("ANALYZE " + ", ".join(f"{settings.postgres_schema}.{t}" for t in tables))
                result["pg_hnsw"] = {
                    "m": "16 (pgvector default)",
                    "ef_construction": "64 (pgvector default)",
                    "ef_search": EF_SEARCH,
                    "iterative_scan": "relaxed_order",
                }
            result["search"] = {
                "now": await search_side(stores.vectors, truth_pool, base["queries_now"], None),
                "as_of_T1": await search_side(stores.vectors, truth_pool, base["queries_t1"], T1),
            }
            if skipped is None:
                result["neighborhoods"] = {
                    "now": await neighborhood_side(stores.graph, base["terms"], None),
                    "as_of_T1": await neighborhood_side(stores.graph, base["terms"], T1),
                }
            if neo4j:
                result["disk"] = volume_sizes("cyberos-ai_qdrant_data", "cyberos-ai_neo4j_data")
            else:
                result["disk"] = {
                    **await postgres_disk(stores.pg, settings.postgres_schema),
                    "volume": volume_sizes("cyberos-ai_pg_memory_data"),  # the same measure as Qdrant's and Neo4j's
                }
                result["explain"] = await explain(stores, settings, base["queries_t1"][0].vector, base["terms"][0])
        finally:
            if restore:
                await restore_mock_data(s, settings)
    return result


async def main(n: int, backends: list[str], restore: bool) -> dict:
    settings = get_settings()
    rev1 = synthetic_corpus(n, dimensions=settings.embedding_dimensions)
    rev2 = revise(rev1, 0.10, seed=2)
    rev3 = revise(rev2, 0.10, seed=3)
    rng = np.random.default_rng(4)
    names = sorted(rev3.sources)
    deleted = sorted(rng.choice(names, size=max(1, len(names) // 100), replace=False).tolist())
    final = replace(rev3, sources={s: c for s, c in rev3.sources.items() if s not in deleted})
    first = replace(rev1, sources={s: c for s, c in rev1.sources.items() if s not in deleted})
    base = {
        "revisions": [("rev1", rev1, T1), ("rev2", rev2, T2), ("rev3", rev3, T3)],
        "deleted": deleted,
        "queries_now": queries(final, QUERIES, seed=5),
        "queries_t1": queries(first, QUERIES, seed=6),
        "terms": term_sets(final, QUERIES, seed=8),
    }
    report: dict = {
        "chunks": n,
        "sources": len(rev1.sources),
        "entities": len(rev1.entities),
        "dimensions": settings.embedding_dimensions,
        "times": {"T1": T1.isoformat(), "T2": T2.isoformat(), "T3": T3.isoformat(), "T4": T4.isoformat()},
        "k": K,
        "queries": QUERIES,
        "backends": {},
    }
    truth_settings = settings.model_copy(update={"memory_backend": "postgres"})
    require_local(truth_settings)
    truth_pool = await create_pool(truth_settings, schema=TRUTH_SCHEMA)
    try:
        await truth_pool.execute(f"DROP SCHEMA IF EXISTS {TRUTH_SCHEMA} CASCADE")
        truth = PgVectorStore(truth_pool, schema=TRUTH_SCHEMA, dimensions=settings.embedding_dimensions)
        await truth.ensure()
        previous = None
        for name, corpus, at in base["revisions"]:
            await vector_stage(truth, corpus, changes(previous, corpus, name), at)
            previous = corpus
        for source in deleted:
            await truth.delete_source(source)
        log.info("ground truth loaded into %s", TRUTH_SCHEMA)
        for backend in backends:
            report["backends"][backend] = await run_backend(backend, base, truth_pool, n, restore)
    finally:
        await truth_pool.execute(f"DROP SCHEMA IF EXISTS {TRUTH_SCHEMA} CASCADE")
        await truth_pool.close()
    return report


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--chunks", type=int, default=10000)
    parser.add_argument("--backend", choices=["qdrant-neo4j", "postgres", "both"], default="both")
    parser.add_argument("--wipe", action="store_true", help="required: the run deletes the dev stores")
    parser.add_argument("--no-restore", action="store_true", help="leave the stores empty (another run follows)")
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    if not args.wipe:
        raise SystemExit("this deletes the dev memory stores of the backend; pass --wipe to go on")
    chosen = ["qdrant-neo4j", "postgres"] if args.backend == "both" else [args.backend]
    out = args.out or Path(f"../evidence/poc-a2/scale-{args.chunks}.json")
    report = asyncio.run(main(args.chunks, chosen, not args.no_restore))
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(report, ensure_ascii=False, indent=2, default=str) + "\n", encoding="utf-8")
    shown = {b: {k: v for k, v in r.items() if k != "explain"} for b, r in report["backends"].items()}
    print(json.dumps(shown, indent=2, default=str))
