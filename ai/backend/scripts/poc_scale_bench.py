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
from neo4j.exceptions import DriverError, Neo4jError

from cyberos_ai.bootstrap import services
from cyberos_ai.core.access import Access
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
        await timed.run(
            store.apply_revision(change.source, added=added, removed=change.removed, observed_at=at, acl=["public"])
        )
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


async def budgeted(stage: Awaitable[dict], name: str, n: int, driver) -> tuple[dict | None, str | None]:
    try:
        return await asyncio.wait_for(stage, NEO4J_STAGE_BUDGET_S), None
    except TimeoutError:
        stopped = await stop_neo4j_transactions(driver)
        return None, f"{name} over {NEO4J_STAGE_BUDGET_S // 60} min at N={n}; the server transaction {stopped}"


async def stop_neo4j_transactions(driver, timeout_s: float = 300) -> str:
    """wait_for cancels only the client: end the write still running in Neo4j, so it cannot slow what is timed next."""
    started = time.perf_counter()
    try:
        while time.perf_counter() - started < timeout_s:
            records, _, _ = await driver.execute_query("SHOW TRANSACTIONS YIELD transactionId, currentQuery")
            running = [r["transactionId"] for r in records if "SHOW TRANSACTIONS" not in (r["currentQuery"] or "")]
            if not running:
                return "was ended"
            await driver.execute_query("TERMINATE TRANSACTIONS $ids", ids=running)
            await asyncio.sleep(2)
        return "was still running after 5 min"
    except (Neo4jError, DriverError) as exc:
        return f"could not be confirmed ended ({type(exc).__name__})"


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


async def ground_truth(settings, base: dict) -> dict[str, list[list[tuple]]]:
    """The exact top-k of every query, from a sequential scan of the same corpus in a throwaway schema without an HNSW
    index. Computed before any backend runs and dropped after, so neither its disk, its cache nor its IO lands in a
    measured run."""
    truth_settings = settings.model_copy(update={"memory_backend": "postgres"})
    require_local(truth_settings)
    pool = await create_pool(truth_settings, schema=TRUTH_SCHEMA)
    try:
        await pool.execute(f"DROP SCHEMA IF EXISTS {TRUTH_SCHEMA} CASCADE")
        truth = PgVectorStore(pool, schema=TRUTH_SCHEMA, dimensions=settings.embedding_dimensions)
        await truth.ensure()
        await pool.execute(f"DROP INDEX {TRUTH_SCHEMA}.chunks_embedding")  # never used for the exact answer
        await pool.execute(f"DROP INDEX IF EXISTS {TRUTH_SCHEMA}.chunks_embedding_active")
        previous = None
        for name, corpus, at in base["revisions"]:
            await vector_stage(truth, corpus, changes(previous, corpus, name), at)
            previous = corpus
        for source in base["deleted"]:
            await truth.delete_source(source)
        exact = {
            "now": [await exact_hits(pool, q.vector, None) for q in base["queries_now"]],
            "as_of_T1": [await exact_hits(pool, q.vector, T1) for q in base["queries_t1"]],
        }
    finally:
        await pool.execute(f"DROP SCHEMA IF EXISTS {TRUTH_SCHEMA} CASCADE")
        await pool.close()
    log.info("ground truth computed for %d queries", sum(len(v) for v in exact.values()))
    return exact


async def search_side(store, asked: list[Query], exact: list[list[tuple]], as_of: datetime | None) -> dict:
    timed, recalls = Timed(), []
    for q, answer in zip(asked, exact, strict=True):
        hits = await timed.run(store.search(q.vector.tolist(), K, as_of, access=Access.everything()))
        recalls.append(recall_at_k([(h.spec_id, h.chunk_key, h.valid_from) for h in hits], answer))
    return {**timed.summary(), "recall_at_15": round(statistics.mean(recalls), 4), "min_recall": round(min(recalls), 4)}


async def neighborhood_side(store, term_sets: list[list[str]], as_of: datetime | None) -> dict:
    timed, sizes = Timed(), []
    for terms in term_sets:
        found = await timed.run(store.neighborhoods(terms, limit=10, as_of=as_of, access=Access.everything()))
        sizes.append(len(found))
    return {**timed.summary(), "mean_facts": round(statistics.mean(sizes), 2)}


def term_sets(corpus: Corpus, n: int, seed: int) -> list[list[str]]:
    """Two terms each: an entity name without its last digit, so a term matches up to ten entities."""
    rng = np.random.default_rng(seed)
    names = [e.split(":", 1)[1] for e in corpus.entities]
    return [[names[i][:-1] for i in rng.integers(len(names), size=2)] for _ in range(n)]


async def explain(stores, settings, vector: np.ndarray, terms: list[str]) -> dict:
    """The plans of the SQL the stores run, now and at T1: the trigram index (spec 6.3), the assertion indexes."""
    schema = settings.postgres_schema
    plans = {}
    for name, at_time in (("now", False), ("as_of_T1", True)):
        args = (T1,) if at_time else ()
        async with stores.pg.acquire() as connection, connection.transaction():
            await connection.execute(SEARCH_SETTINGS)
            rows = await connection.fetch(
                "EXPLAIN (ANALYZE, BUFFERS) " + search_sql(f"{schema}.chunks", at_time=at_time), vector, K, *args
            )
        plans[f"search_{name}"] = "\n".join(r[0] for r in rows)
        rows = await stores.pg.fetch(
            "EXPLAIN (ANALYZE, BUFFERS) " + neighborhoods_sql(schema, at_time=at_time), like_patterns(terms), 10, *args
        )
        plans[f"neighborhoods_{name}"] = "\n".join(r[0] for r in rows)
    past, both = plans["neighborhoods_as_of_T1"], ("now", "as_of_T1")
    return {
        "search_uses_hnsw": all("chunks_embedding" in plans[f"search_{w}"] for w in both),
        "neighborhoods_use_trigram": all("entities_name_trgm" in plans[f"neighborhoods_{w}"] for w in both),
        "past_neighborhoods_use_assertion_indexes": "Seq Scan on entity_assertions" not in past
        and "Seq Scan on relation_assertions" not in past,
        "plans": plans,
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


QDRANT_SEARCH_EF = (
    "unset in the query: Qdrant falls back to the index's ef_construct "
    "(lib/segment/src/index/hnsw_index/hnsw/read_view/search.rs: params.hnsw_ef.unwrap_or(self.config.ef))"
)
SETTLE_POLLS = 5  # one a second


async def qdrant_index_settled(client, collection: str, timeout_s: float = 1800) -> dict:
    """Qdrant builds HNSW in the background, pgvector inside each insert, so the wait after a vector stage belongs to
    Qdrant's ingest. Settled: green, and points, indexed vectors and segments unchanged for SETTLE_POLLS polls. Segments
    under the indexing threshold stay unindexed and are searched exactly, as in production."""
    started, last, stable = time.perf_counter(), None, 0
    while True:
        info = await client.get_collection(collection)
        state = (info.points_count, info.indexed_vectors_count, info.segments_count)
        stable = stable + 1 if state == last and info.status.value == "green" else 0
        last = state
        if stable >= SETTLE_POLLS or time.perf_counter() - started > timeout_s:
            return {
                "waited_s": round(time.perf_counter() - started, 1),
                "of_which_settle_window_s": SETTLE_POLLS,
                "status": info.status.value,
                "points": info.points_count,
                "indexed_vectors": info.indexed_vectors_count,
                "segments": info.segments_count,
            }
        await asyncio.sleep(1)


async def measure(backend: str, stores, settings, base: dict, exact: dict, n: int, result: dict) -> None:
    """Fills `result` as it goes, so a failure keeps what was measured."""
    neo4j = backend == "qdrant-neo4j"
    skipped = None
    previous = None
    for name, corpus, at in base["revisions"]:
        todo = changes(previous, corpus, name)
        stage = {"sources": len(todo), "vector": await vector_stage(stores.vectors, corpus, todo, at)}
        if neo4j:
            stage["vector"]["qdrant_index"] = await qdrant_index_settled(stores.qdrant, settings.qdrant_collection)
        if neo4j and skipped is None:
            stage["graph"], skipped = await budgeted(graph_stage(stores.graph, todo, at), name, n, stores.neo4j)
        elif not neo4j:
            stage["graph"] = await graph_stage(stores.graph, todo, at)
        result["stages"][name] = stage
        previous = corpus
        log.info("%s %s: %s", backend, name, stage)
    deleted = base["deleted"]
    stage = {"sources": len(deleted), "vector": await delete_stage(stores.vectors.delete_source, deleted)}
    graph_delete = delete_stage(lambda src: stores.graph.delete_source(src, observed_at=T4), deleted)
    if neo4j and skipped is None:
        stage["graph"], skipped = await budgeted(graph_delete, "delete", n, stores.neo4j)
    elif not neo4j:
        stage["graph"] = await graph_delete
    else:
        graph_delete.close()  # never awaited: the Neo4j side stopped
    result["stages"]["delete"] = stage
    log.info("%s delete: %s", backend, stage)

    if neo4j:
        info = await stores.qdrant.get_collection(settings.qdrant_collection)
        result["qdrant_index"] = {
            **await qdrant_index_settled(stores.qdrant, settings.qdrant_collection),
            "hnsw_m": info.config.hnsw_config.m,
            "hnsw_ef_construct": info.config.hnsw_config.ef_construct,
            "search_ef": QDRANT_SEARCH_EF,
        }
        result["neo4j_graph"] = NEO4J_LABEL
        result["neo4j_skipped"] = skipped
    else:
        # fresh statistics for the planner; Qdrant was given its indexing time after every stage
        tables = ("chunks", "entities", "relations", "entity_assertions", "relation_assertions")
        await stores.pg.execute("ANALYZE " + ", ".join(f"{settings.postgres_schema}.{t}" for t in tables))
        result["pg_hnsw"] = {
            "m": "16 (pgvector default)",
            "ef_construction": "64 (pgvector default)",
            "ef_search": EF_SEARCH,
            "iterative_scan": "relaxed_order",
        }
    result["search"] = {
        "now": await search_side(stores.vectors, base["queries_now"], exact["now"], None),
        "as_of_T1": await search_side(stores.vectors, base["queries_t1"], exact["as_of_T1"], T1),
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


async def run_backend(backend: str, base: dict, exact: dict, n: int, restore: bool, save: Callable[[dict], None]):
    settings = get_settings().model_copy(update={"memory_backend": backend})
    require_local(settings)
    result: dict = {"stages": {}}
    async with services(settings) as s:
        await admin_of(s.stores, settings).wipe()
        try:
            await measure(backend, s.stores, settings, base, exact, n, result)
        except Exception as exc:
            result["error"] = f"{type(exc).__name__}: {exc}"
            raise
        finally:
            save(result)  # before the restore: a restore that fails must not lose hours of measurement
            if restore:
                try:
                    await restore_mock_data(s, settings)
                except Exception:
                    log.exception("restoring %s to mock_data failed: run the two ingest scripts by hand", backend)


async def main(n: int, backends: list[str], restore: bool, out: Path) -> dict:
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
    exact = await ground_truth(settings, base)

    for backend in backends:

        def save(result: dict, backend: str = backend) -> None:
            report["backends"][backend] = result
            out.parent.mkdir(parents=True, exist_ok=True)
            out.write_text(json.dumps(report, ensure_ascii=False, indent=2, default=str) + "\n", encoding="utf-8")

        await run_backend(backend, base, exact, n, restore, save)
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
    report = asyncio.run(main(args.chunks, chosen, not args.no_restore, out))
    shown = {b: {k: v for k, v in r.items() if k != "explain"} for b, r in report["backends"].items()}
    print(json.dumps(shown, indent=2, default=str))
