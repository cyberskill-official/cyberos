"""Scale Benchmark: tenant-filtered vector search at 100k chunks on Postgres + pgvector >= 0.8.

Answers #297 (comment 6342079640, section 2): recall@15 at 100k chunks with `hnsw.iterative_scan`
and with filtering by project/tenant before the search.

Corpus: 100 topic clusters; every chunk gets a topic and, independently, a tenant. A tenant's
nearest neighbours therefore sit among other tenants' chunks, which is what makes a filtered
HNSW search hard (the 2026-10-23 version gave each tenant its own cluster, so the filter never
removed a neighbour and every setting scored 1.0).

Strategies, per tenant selectivity (1% and 10%):
- hnsw_postfilter: the HNSW index (chunks_embedding, as in schema.sql), the tenant
  filter applied to its candidates; swept over iterative_scan off / relaxed_order / strict_order
  and ef_search. Seq scans are disabled so the index is what gets measured.
- planner_auto: the same query once schema.sql's btree index chunks_project_id exists, planner free.
- exact_prefilter: the tenant's rows first (MATERIALIZED CTE), then an exact sort; the
  "filter before the search" strategy. Exact by construction, so it is about latency.
Plus unfiltered HNSW for reference.

Each configuration records recall@15 against an exact seq-scan ground truth, rank-1 accuracy,
mean rows returned (< 15 means the filter starved the candidate list), p50/p95 latency, and the
plan from EXPLAIN (ANALYZE) so a recall number can be tied to the path that produced it.
"""

import asyncio
import json
import logging
import os
import statistics
import time
from pathlib import Path
from urllib.parse import urlparse

import numpy as np

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
log = logging.getLogger("scale_100k_bench")

REPO_ROOT = Path(__file__).resolve().parents[2]
EVIDENCE_OUT = REPO_ROOT / "evidence" / "poc-a2" / "scale-100k-iterative-scan.json"

SCHEMA = "scale_100k_eval"
TOTAL_CHUNKS = 100000
DIMS = 1024
TOPICS = 100
K = 15
NEIGHBOURHOOD = 100  # unfiltered exact neighbours used to measure how many pass the tenant filter
QUERIES_PER_MODE = 50
TENANTS = {"1pct": ("tenant_1pct", 1000), "10pct": ("tenant_10pct", 10000)}
POSTGRES_URL = os.environ.get(
    "POSTGRES_URL",
    "postgresql://cyberos:cyberos@localhost:5433/memory",
)


def unit_vectors(v: np.ndarray) -> np.ndarray:
    return (v / np.linalg.norm(v, axis=-1, keepdims=True)).astype(np.float32)


def generate_corpus(n: int, dims: int = DIMS, seed: int = 42):
    rng = np.random.default_rng(seed)
    log.info("Generating %d synthetic %d-dim vectors in %d topics...", n, dims, TOPICS)

    centroids = unit_vectors(rng.standard_normal((TOPICS, dims)))
    topics = rng.integers(0, TOPICS, size=n)
    vectors = unit_vectors(centroids[topics] + rng.normal(0, 0.05, (n, dims)).astype(np.float32))

    # Tenants are assigned independently of topics: 1% and 10% tenants, the rest in 89 others.
    tenants = np.empty(n, dtype=object)
    order = rng.permutation(n)
    start = 0
    for name, size in TENANTS.values():
        tenants[order[start : start + size]] = name
        start += size
    rest = order[start:]
    tenants[rest] = [f"tenant_other_{i % 89:03d}" for i in range(len(rest))]

    def queries_from(rows: np.ndarray) -> np.ndarray:
        drawn = rng.choice(rows, size=QUERIES_PER_MODE, replace=False)
        return unit_vectors(vectors[drawn] + rng.normal(0, 0.05, (QUERIES_PER_MODE, dims)).astype(np.float32))

    queries = {key: queries_from(np.flatnonzero(tenants == name)) for key, (name, _) in TENANTS.items()}
    queries["unfiltered"] = queries_from(np.arange(n))
    return tenants.tolist(), vectors, queries


async def setup_database(pool, tenants: list[str], vectors: np.ndarray) -> float:
    # Always rebuilt: reusing a schema left by an earlier corpus would measure the wrong data.
    log.info("Setting up database schema %s...", SCHEMA)
    await pool.execute(f"DROP SCHEMA IF EXISTS {SCHEMA} CASCADE; CREATE SCHEMA {SCHEMA};")
    await pool.execute(f"""
        CREATE TABLE {SCHEMA}.chunks (
            id SERIAL PRIMARY KEY,
            chunk_key TEXT NOT NULL,
            project_id TEXT NOT NULL,
            valid_from TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            valid_to TIMESTAMPTZ,
            embedding vector({DIMS}) NOT NULL
        );
    """)

    log.info("Batch inserting %d records...", len(tenants))
    records = [(f"chk_{i:06d}", tenants[i], vectors[i]) for i in range(len(tenants))]
    async with pool.acquire() as conn:
        await conn.copy_records_to_table(
            "chunks",
            records=records,
            columns=["chunk_key", "project_id", "embedding"],
            schema_name=SCHEMA,
        )

    log.info("Creating HNSW index (m = 16, ef_construction = 128)...")
    start_idx = time.perf_counter()
    await pool.execute(f"""
        CREATE INDEX chunks_embedding ON {SCHEMA}.chunks
        USING hnsw (embedding vector_cosine_ops)
        WITH (m = 16, ef_construction = 128);
    """)
    idx_duration = time.perf_counter() - start_idx
    log.info("HNSW index created in %.2fs", idx_duration)

    await pool.execute(f"ANALYZE {SCHEMA}.chunks;")
    return idx_duration


def tenant_where(tenant: str | None) -> str:
    where = "WHERE valid_to IS NULL"
    if tenant:
        where += f" AND project_id = '{tenant}'"
    return where


async def exact_neighbours(pool, queries: np.ndarray, tenant: str | None, limit: int) -> list[list[tuple]]:
    """Exact top-`limit` (id, project_id) by sequential scan."""
    out = []
    async with pool.acquire() as conn, conn.transaction():
        await conn.execute("SET LOCAL enable_indexscan = off; SET LOCAL enable_bitmapscan = off;")
        for q in queries:
            rows = await conn.fetch(
                f"SELECT id, project_id FROM {SCHEMA}.chunks {tenant_where(tenant)} "
                f"ORDER BY embedding <=> $1 LIMIT {limit}",
                q,
            )
            out.append([(r["id"], r["project_id"]) for r in rows])
    return out


def plan_summary(node: dict) -> str:
    """'Limit > Index Scan(chunks_embedding)'-style path of an EXPLAIN JSON plan."""
    label = node["Node Type"]
    if node.get("Index Name"):
        label += f"({node['Index Name']})"
    children = node.get("Plans", [])
    if not children:
        return label
    return label + " > " + " + ".join(plan_summary(c) for c in children)


def search_sql(tenant: str | None, strategy: str) -> str:
    if strategy == "exact_prefilter":
        return (
            f"WITH scoped AS MATERIALIZED ("
            f"  SELECT id, embedding FROM {SCHEMA}.chunks {tenant_where(tenant)}"
            f") SELECT id FROM scoped ORDER BY embedding <=> $1 LIMIT {K}"
        )
    return (
        f"WITH nearest AS MATERIALIZED ("
        f"  SELECT id, embedding <=> $1 AS distance"
        f"  FROM {SCHEMA}.chunks {tenant_where(tenant)}"
        f"  ORDER BY embedding <=> $1 LIMIT {K}"
        f") SELECT id FROM nearest ORDER BY distance"
    )


async def run_query_sweep(
    pool,
    queries: np.ndarray,
    ground_truth: list[list[tuple]],
    *,
    strategy: str,
    tenant: str | None,
    iterative_scan: str = "off",
    ef_search: int = 40,
    max_scan_tuples: int = 20000,
) -> dict:
    sql = search_sql(tenant, strategy)
    settings = [f"SET LOCAL hnsw.iterative_scan = '{iterative_scan}'", f"SET LOCAL hnsw.ef_search = {ef_search}"]
    if iterative_scan != "off":
        settings.append(f"SET LOCAL hnsw.max_scan_tuples = {max_scan_tuples}")
    if strategy == "hnsw_postfilter":
        settings += ["SET LOCAL enable_seqscan = off", "SET LOCAL enable_bitmapscan = off"]
    settings_sql = "; ".join(settings) + ";"

    durations_ms = []
    found_results = []
    async with pool.acquire() as conn:
        for q in queries:
            async with conn.transaction():
                await conn.execute(settings_sql)
                t0 = time.perf_counter()
                rows = await conn.fetch(sql, q)
                durations_ms.append((time.perf_counter() - t0) * 1000)
                found_results.append([r["id"] for r in rows])
        async with conn.transaction():
            await conn.execute(settings_sql)
            explain = await conn.fetchval(f"EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) {sql}", queries[0])
    plan = (json.loads(explain) if isinstance(explain, str) else explain)[0]["Plan"]

    expected = [[i for i, _ in gt[:K]] for gt in ground_truth]
    recalls = [len(set(f) & set(e)) / len(e) if e else 1.0 for f, e in zip(found_results, expected, strict=True)]
    rank1 = [1 if (f and e and f[0] == e[0]) else 0 for f, e in zip(found_results, expected, strict=True)]

    return {
        "recall_at_15": round(float(statistics.mean(recalls)), 4),
        "rank1_accuracy": round(float(statistics.mean(rank1)), 4),
        "mean_rows_returned": round(float(statistics.mean(len(f) for f in found_results)), 2),
        "queries_short_of_k": sum(1 for f in found_results if len(f) < K),
        "p50_ms": round(float(np.percentile(durations_ms, 50)), 2),
        "p95_ms": round(float(np.percentile(durations_ms, 95)), 2),
        "plan": plan_summary(plan),
    }


def log_result(scenario: str, tag: str, res: dict) -> None:
    log.info(
        "  %s [%s]: recall=%.4f rank1=%.4f rows=%.1f p50=%.2fms p95=%.2fms plan=%s",
        scenario,
        tag,
        res["recall_at_15"],
        res["rank1_accuracy"],
        res["mean_rows_returned"],
        res["p50_ms"],
        res["p95_ms"],
        res["plan"],
    )


async def main():
    import asyncpg
    from pgvector.asyncpg import register_vector

    pool = await asyncpg.create_pool(POSTGRES_URL, init=register_vector)
    parsed = urlparse(POSTGRES_URL)
    log.info("Connected to PostgreSQL at %s:%s/%s", parsed.hostname, parsed.port, parsed.path.lstrip("/"))
    versions = await pool.fetchrow(
        "SELECT current_setting('server_version') AS postgres, extversion AS pgvector "
        "FROM pg_extension WHERE extname = 'vector'"
    )

    tenants, vectors, queries = generate_corpus(TOTAL_CHUNKS, DIMS)
    idx_time = await setup_database(pool, tenants, vectors)

    results = {
        "generated_at": time.strftime("%Y-%m-%d %H:%M:%S"),
        "postgres": versions["postgres"],
        "pgvector": versions["pgvector"],
        "chunks": TOTAL_CHUNKS,
        "dimensions": DIMS,
        "topics": TOPICS,
        "corpus": "tenant assigned independently of topic cluster",
        "k": K,
        "queries_per_mode": QUERIES_PER_MODE,
        "hnsw_index": {"m": 16, "ef_construction": 128, "build_time_s": round(idx_time, 2)},
        "scenarios": {},
    }

    filtered = {}
    for key, (tenant, size) in TENANTS.items():
        log.info("Ground truth for %s (%s, %d chunks)...", key, tenant, size)
        gt = await exact_neighbours(pool, queries[key], tenant, K)
        around = await exact_neighbours(pool, queries[key], None, NEIGHBOURHOOD)
        share = statistics.mean(sum(1 for _, p in nb if p == tenant) / len(nb) for nb in around)
        filtered[key] = (tenant, gt, round(float(share), 4))
    log.info("Ground truth for unfiltered queries...")
    gt_unfiltered = await exact_neighbours(pool, queries["unfiltered"], None, K)

    # HNSW with the tenant filter applied to its candidates (no btree index yet).
    for key, (tenant, gt, share) in filtered.items():
        scenario = {"tenant": tenant, "tenant_share_of_unfiltered_top100": share, "hnsw_postfilter": {}}
        efs = [40, 100, 200, 400]
        for it_scan in ["off", "relaxed_order", "strict_order"]:
            for ef in efs:
                for max_tup in [20000, 50000] if it_scan != "off" else [20000]:
                    tag = f"iter={it_scan}_ef={ef}_max={max_tup}"
                    res = await run_query_sweep(
                        pool,
                        queries[key],
                        gt,
                        strategy="hnsw_postfilter",
                        tenant=tenant,
                        iterative_scan=it_scan,
                        ef_search=ef,
                        max_scan_tuples=max_tup,
                    )
                    log_result(key, f"hnsw {tag}", res)
                    scenario["hnsw_postfilter"][tag] = res
        results["scenarios"][f"selectivity_{key}"] = scenario

    log.info("Creating schema.sql's btree index on project_id...")
    await pool.execute(f"CREATE INDEX chunks_project_id ON {SCHEMA}.chunks (project_id); ANALYZE {SCHEMA}.chunks;")
    for key, (tenant, gt, _) in filtered.items():
        scenario = results["scenarios"][f"selectivity_{key}"]
        scenario["planner_auto"] = {}
        for it_scan in ["off", "relaxed_order"]:
            tag = f"iter={it_scan}_ef=100"
            res = await run_query_sweep(
                pool,
                queries[key],
                gt,
                strategy="planner_auto",
                tenant=tenant,
                iterative_scan=it_scan,
                ef_search=100,
            )
            log_result(key, f"auto {tag}", res)
            scenario["planner_auto"][tag] = res
        res = await run_query_sweep(pool, queries[key], gt, strategy="exact_prefilter", tenant=tenant)
        log_result(key, "exact_prefilter", res)
        scenario["exact_prefilter"] = res

    unfiltered = {}
    for it_scan in ["off", "relaxed_order"]:
        for ef in [40, 100, 200]:
            tag = f"iter={it_scan}_ef={ef}"
            res = await run_query_sweep(
                pool,
                queries["unfiltered"],
                gt_unfiltered,
                strategy="hnsw_postfilter",
                tenant=None,
                iterative_scan=it_scan,
                ef_search=ef,
            )
            log_result("unfiltered", tag, res)
            unfiltered[tag] = res
    results["scenarios"]["unfiltered_100k"] = unfiltered

    await pool.execute(f"DROP SCHEMA IF EXISTS {SCHEMA} CASCADE;")
    await pool.close()

    EVIDENCE_OUT.parent.mkdir(parents=True, exist_ok=True)
    EVIDENCE_OUT.write_text(json.dumps(results, indent=2), encoding="utf-8")
    log.info("Results saved to %s", EVIDENCE_OUT)


if __name__ == "__main__":
    asyncio.run(main())
