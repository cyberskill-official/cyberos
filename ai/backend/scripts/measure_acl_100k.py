"""ACL filtering at 100k chunks (PoC-B T7, #297): does the production search filter on acl_principals before
ranking, and is recall@15 >= 0.95 for a narrow (1%) and a broad (10%) ACL?

The table is the real one (schema.sql through ensure_schema, so its HNSW and GIN indexes as deployed) in its own
schema, filled with the corpus of measure_scale_100k_filters.py: 100k synthetic 1024-dim vectors in 100 topic
clusters, each chunk's ACL drawn independently of its topic. Ways of searching, each against an exact seq-scan ground
truth, with the plan from EXPLAIN (ANALYZE):
- production: pg_vector_store.search_sql with acl_filter under SEARCH_SETTINGS, the planner free, run as the app runs
  it (asyncpg's statement cache on, one connection serving the narrow reader, then the broad one, then the narrow one
  again: after five runs Postgres may reuse a generic plan chosen without the principals);
- production_custom_plan: the same with the statement cache off, so each query is planned with its own principals;
- hnsw_postfilter: the same query with seq and bitmap scans off, i.e. HNSW then the ACL filter;
- gin_prefilter: the ACL rows first (MATERIALIZED CTE over the GIN index), then an exact sort.

Usage:  cd ai/backend && uv run --env-file ../.env python scripts/measure_acl_100k.py
"""

import asyncio
import json
import logging
import os
import statistics
import sys
import time
from datetime import UTC, datetime
from pathlib import Path

import asyncpg
import numpy as np
from pgvector.asyncpg import register_vector

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from cyberos_ai.infrastructure.postgres.pg_vector_store import SEARCH_SETTINGS, search_sql  # noqa: E402
from cyberos_ai.infrastructure.postgres.schema import ensure_schema  # noqa: E402
from scripts.measure_scale_100k_filters import DIMS, TOTAL_CHUNKS, K, generate_corpus, plan_summary  # noqa: E402

log = logging.getLogger("acl_100k")
SCHEMA = "acl_100k_eval"
OUT = Path(__file__).resolve().parents[2] / "evidence" / "poc-b" / "t7-acl-100k.json"
# the corpus's 1% and 10% tenants become a narrow and a broad ACL; every other chunk belongs to another group
ACL_OF = {"tenant_1pct": "github_repo:mock/narrow", "tenant_10pct": "google_group:broad@mock"}
READERS = {
    "narrow_1pct": ["public", "user:r1", "github_repo:mock/narrow"],
    "broad_10pct": ["public", "user:r2", "google_group:broad@mock"],
}
QUERY_SET = {"narrow_1pct": "1pct", "broad_10pct": "10pct"}
GIN_PREFILTER = (
    f"WITH readable AS MATERIALIZED (SELECT chunk_key, embedding FROM {SCHEMA}.chunks "
    "WHERE valid_to IS NULL AND acl_principals && $3::text[]) "
    "SELECT chunk_key, embedding <=> $1::vector AS distance FROM readable ORDER BY distance LIMIT $2"
)
NO_SEQ_NO_BITMAP = "; SET LOCAL enable_seqscan = off; SET LOCAL enable_bitmapscan = off"


async def load(pool, tenants: list[str], vectors: np.ndarray) -> dict:
    await pool.execute(f"DROP SCHEMA IF EXISTS {SCHEMA} CASCADE")
    await ensure_schema(pool, schema=SCHEMA, dimensions=DIMS)
    indexes = {
        r["indexname"]: r["indexdef"]
        for r in await pool.fetch(
            "SELECT indexname, indexdef FROM pg_indexes WHERE schemaname = $1 AND tablename = 'chunks' "
            "AND indexname IN ('chunks_embedding', 'chunks_acl')",
            SCHEMA,
        )
    }
    for name in indexes:  # built once after the copy, exactly as schema.sql defines them
        await pool.execute(f"DROP INDEX {SCHEMA}.{name}")
    now = datetime.now(UTC)
    records = [
        (
            f"doc-{i // 10}",
            f"k{i}",
            "1",
            ["# 1"],
            f"chunk {i}",
            "APPROVED",
            i % 10,
            vectors[i],
            now,
            "CyberOS",
            [ACL_OF.get(tenants[i], f"github_repo:mock/{tenants[i]}")],
        )
        for i in range(len(tenants))
    ]
    columns = [
        "spec_id",
        "chunk_key",
        "revision",
        "headings",
        "content",
        "status",
        "chunk_index",
        "embedding",
        "valid_from",
        "project_id",
        "acl_principals",
    ]
    async with pool.acquire() as conn:
        await conn.copy_records_to_table("chunks", schema_name=SCHEMA, records=records, columns=columns)
    built = {}
    for name, definition in indexes.items():
        started = time.perf_counter()
        await pool.execute(definition)
        built[name] = {"definition": definition, "build_s": round(time.perf_counter() - started, 1)}
    await pool.execute(f"ANALYZE {SCHEMA}.chunks")
    return built


async def exact(pool, queries, principals) -> list[list[str]]:
    out = []
    async with pool.acquire() as conn, conn.transaction():
        await conn.execute("SET LOCAL enable_indexscan = off; SET LOCAL enable_bitmapscan = off")
        for q in queries:
            rows = await conn.fetch(
                f"SELECT chunk_key FROM {SCHEMA}.chunks WHERE valid_to IS NULL AND acl_principals && $2::text[] "
                f"ORDER BY embedding <=> $1 LIMIT {K}",
                q,
                principals,
            )
            out.append([r["chunk_key"] for r in rows])
    return out


async def sweep(conn, sql: str, settings: str, queries, principals, truth) -> dict:
    found, ms = [], []
    for q in queries:
        async with conn.transaction():
            await conn.execute(settings)
            started = time.perf_counter()
            rows = await conn.fetch(sql, q, K, principals)
            ms.append((time.perf_counter() - started) * 1000)
            found.append([r["chunk_key"] for r in rows])
    async with conn.transaction():
        await conn.execute(settings)
        explain = await conn.fetchval(f"EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) {sql}", queries[0], K, principals)
    plan = (json.loads(explain) if isinstance(explain, str) else explain)[0]["Plan"]
    recall = [len(set(f) & set(t)) / len(t) for f, t in zip(found, truth, strict=True)]
    return {
        "recall_at_15": round(statistics.mean(recall), 4),
        "min_recall": round(min(recall), 4),
        "queries_short_of_k": sum(len(f) < K for f in found),
        "p50_ms": round(float(np.percentile(ms, 50)), 2),
        "p95_ms": round(float(np.percentile(ms, 95)), 2),
        "explain_plan_of_first_query": plan_summary(plan),
        "explain_uses_acl_index": "chunks_acl" in json.dumps(plan),
    }


async def main() -> None:
    url = os.environ["POSTGRES_URL"]
    pool = await asyncpg.create_pool(url, init=register_vector, min_size=1, max_size=4)
    app_like = await asyncpg.connect(url)  # statement cache on, as the app's pool
    await register_vector(app_like)
    uncached = await asyncpg.connect(url, statement_cache_size=0)
    await register_vector(uncached)
    versions = await pool.fetchrow(
        "SELECT current_setting('server_version') AS postgres, extversion AS pgvector FROM pg_extension "
        "WHERE extname = 'vector'"
    )
    tenants, vectors, queries = generate_corpus(TOTAL_CHUNKS, DIMS)
    started = time.perf_counter()
    indexes = await load(pool, tenants, vectors)
    log.info("loaded %d chunks in %.0f s", TOTAL_CHUNKS, time.perf_counter() - started)
    production = search_sql(f"{SCHEMA}.chunks", at_time=False, acl_filter=True)
    results = {
        "generated_at": time.strftime("%Y-%m-%d %H:%M:%S"),
        "postgres": versions["postgres"],
        "pgvector": versions["pgvector"],
        "chunks": TOTAL_CHUNKS,
        "dimensions": DIMS,
        "k": K,
        "queries_per_reader": len(queries["1pct"]),
        "indexes": indexes,
        "production_sql": production,
        "production_settings": SEARCH_SETTINGS,
        "readers": {},
    }
    truths = {r: await exact(pool, queries[QUERY_SET[r]], p) for r, p in READERS.items()}
    for reader, principals in READERS.items():
        qs, truth = queries[QUERY_SET[reader]], truths[reader]
        results["readers"][reader] = {
            "principals": principals,
            "production": await sweep(app_like, production, SEARCH_SETTINGS, qs, principals, truth),
            "production_custom_plan": await sweep(uncached, production, SEARCH_SETTINGS, qs, principals, truth),
            "hnsw_postfilter": await sweep(
                uncached, production, SEARCH_SETTINGS + NO_SEQ_NO_BITMAP, qs, principals, truth
            ),
            "gin_prefilter": await sweep(uncached, GIN_PREFILTER, "SELECT 1", qs, principals, truth),
        }
    results["readers"]["narrow_1pct"]["production_after_broad"] = await sweep(
        app_like, production, SEARCH_SETTINGS, queries["1pct"], READERS["narrow_1pct"], truths["narrow_1pct"]
    )
    for reader, ways in results["readers"].items():
        for way, res in ways.items():
            if isinstance(res, dict):
                log.info(
                    "%s %s: recall %.4f (min %.2f) p50 %.1f ms plan %s",
                    reader,
                    way,
                    res["recall_at_15"],
                    res["min_recall"],
                    res["p50_ms"],
                    res["explain_plan_of_first_query"],
                )
    await app_like.close()
    await uncached.close()
    await pool.execute(f"DROP SCHEMA IF EXISTS {SCHEMA} CASCADE")
    await pool.close()
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8")
    log.info("saved %s", OUT)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    asyncio.run(main())
