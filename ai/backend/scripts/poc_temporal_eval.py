"""PoC-A evaluation (#297): three revisions of the mock specs through the temporal memory, measured.

rev1 = mock_data; rev2 and rev3 = the files of poc/temporal/revN over the previous revision, minus the specs labels.yaml
deletes. Each revision is ingested into the memory stores (MEMORY_BACKEND, or --backend: Qdrant + Neo4j or Postgres)
at its own time, with the real local models. Then:
- labels.yaml: which entities and edges each spec must stop, start or keep stating (invalidation recall, wrong closes);
- questions.yaml: ten questions asked for the time of a revision (as_of), judged on the top-5 search results, plus
  controls asked right after a revision (`ask_after`) that show a question can fail;
- the deleted spec leaves no point, node, relationship or Source that names it, and the users table it shared stays.

WIPES the backend's dev stores (local hosts only): the Qdrant collections and the whole Neo4j graph, or the Postgres
schema POSTGRES_SCHEMA; and ingests mock_data again at the end.
Usage, from ai/backend, with the dev stack, Ollama and the re-ranker running:
  uv run --env-file ../.env python -m scripts.poc_temporal_eval --wipe [--backend qdrant-neo4j|postgres] \
    [--out ../evidence/poc-a/eval.json]
"""

import argparse
import asyncio
import json
import logging
import re
from collections import defaultdict
from dataclasses import asdict
from datetime import UTC, datetime
from pathlib import Path
from typing import Protocol
from urllib.parse import urlparse

import yaml
from qdrant_client import models

from cyberos_ai.bootstrap import services
from cyberos_ai.core.access import Access
from cyberos_ai.core.config import get_settings
from cyberos_ai.core.prompts import load_prompt
from cyberos_ai.services.embedding import EmbeddingService
from cyberos_ai.services.graph_extraction import GraphExtractor
from cyberos_ai.services.graph_ingestion import ingest_graph_revision
from cyberos_ai.services.ingestion import ingest_documents, load_source

log = logging.getLogger("poc_temporal_eval")
DATA = Path("poc/temporal")
MOCK = Path("mock_data")
REVISIONS = ["rev1", "rev2", "rev3"]
LOCAL_HOSTS = {"localhost", "127.0.0.1", "vector-db", "graph-db", "qdrant", "neo4j", "pg-memory"}

_STATED = """
MATCH (n) WHERE n.valid_to IS NULL AND NOT n:Source
UNWIND n.asserted_by AS a
RETURN DISTINCT split(a, '#')[0] AS spec, labels(n)[0] AS label, n.name AS name
"""

_STATED_EDGES = """
MATCH (a)-[r]->(b) WHERE r.open
UNWIND r.asserted_by AS x
RETURN DISTINCT split(x, '#')[0] AS spec, labels(a)[0] AS from_label, a.name AS from_name,
       labels(b)[0] AS to_label, b.name AS to_name
"""

# the same reads on Postgres: open assertion rows
_SQL_STATED = """
SELECT DISTINCT a.source_id AS spec, e.label, e.name
FROM {s}.entity_assertions a JOIN {s}.entities e ON e.id = a.entity_id WHERE a.valid_to IS NULL
"""

_SQL_STATED_EDGES = """
SELECT DISTINCT a.source_id AS spec, f.label AS from_label, f.name AS from_name, t.label AS to_label, t.name AS to_name
FROM {s}.relation_assertions a JOIN {s}.relations r ON r.id = a.relation_id
JOIN {s}.entities f ON f.id = r.src JOIN {s}.entities t ON t.id = r.dst
WHERE a.valid_to IS NULL
"""

_SQL_LEFTOVERS = """
SELECT
    (SELECT count(DISTINCT entity_id) FROM {s}.entity_assertions WHERE source_id = $1) AS nodes,
    (SELECT count(DISTINCT relation_id) FROM {s}.relation_assertions WHERE source_id = $1) AS relationships,
    (SELECT count(*) FROM {s}.graph_sources WHERE id = $1) AS source_nodes,
    (SELECT count(*) FROM {s}.chunks WHERE spec_id = $1) AS points,
    EXISTS (SELECT 1 FROM {s}.entity_assertions WHERE entity_id = 'db_table:users' AND valid_to IS NULL)
        AS users_table_open,
    ARRAY(SELECT DISTINCT source_id FROM {s}.entity_assertions
          WHERE entity_id = 'db_table:users' AND valid_to IS NULL ORDER BY 1) AS users_table_specs
"""


def require_local(settings) -> None:
    if settings.memory_backend == "postgres":
        hosts = {urlparse(settings.postgres_url.get_secret_value()).hostname}
    else:
        hosts = {urlparse(settings.qdrant_url).hostname, urlparse(settings.neo4j_uri).hostname}
    if not hosts <= LOCAL_HOSTS:
        raise SystemExit(f"refusing to wipe stores that are not local: {sorted(hosts)}")


def revision_files(name: str, previous: dict[str, Path], deleted: list[str]) -> dict[str, Path]:
    files = dict(previous) if previous else {p.name: p for p in sorted(MOCK.glob("*.md"))}
    overlay = DATA / name
    if overlay.is_dir():
        files |= {p.name: p for p in sorted(overlay.glob("*.md"))}
    return {n: p for n, p in files.items() if load_source(p)[0].source_id not in deleted}


async def ingest_revision(files, deleted, *, stores, extractor, embedder) -> dict:
    now = datetime.now(UTC)
    for spec_id in deleted:
        await stores.graph.delete_source(spec_id, observed_at=now)
        await stores.vectors.delete_source(spec_id)
        await stores.documents.delete(spec_id)
    vector = await ingest_documents(
        list(files), embedder=embedder, vectors=stores.vectors, documents=stores.documents, observed_at=now
    )
    graph = {}
    for path in files:
        source, chunks = load_source(path)
        report = await ingest_graph_revision(source, chunks, extractor=extractor, store=stores.graph, observed_at=now)
        graph[source.source_id] = asdict(report)
    return {"observed_at": now.isoformat(), "vector": asdict(vector), "graph": graph}


class StoreAdmin(Protocol):
    """What the evaluation reads and resets beyond the memory ports, per backend."""

    async def wipe(self) -> None: ...

    async def stated(self) -> dict[str, dict[str, set]]:
        """Per spec: the nodes (label, name) and the edges (from label, name, to label, name) it asserts now."""
        ...

    async def leftovers(self, spec_id: str) -> dict:
        """What still names a deleted spec (all 0 when it is gone), and the shared users table."""
        ...


class QdrantNeo4jAdmin:
    def __init__(self, stores, settings) -> None:
        self._stores, self._settings = stores, settings

    async def wipe(self) -> None:
        for name in (self._settings.qdrant_collection, self._settings.documents_collection):
            if await self._stores.qdrant.collection_exists(name):
                await self._stores.qdrant.delete_collection(name)
        await self._stores.neo4j.execute_query("MATCH (n) DETACH DELETE n")
        await ensure_all(self._stores)

    async def stated(self) -> dict[str, dict[str, set]]:
        driver = self._stores.neo4j
        found: dict[str, dict[str, set]] = defaultdict(lambda: {"nodes": set(), "edges": set()})
        records, _, _ = await driver.execute_query(_STATED)
        for r in records:
            found[r["spec"]]["nodes"].add((r["label"], r["name"]))
        records, _, _ = await driver.execute_query(_STATED_EDGES)
        for r in records:
            found[r["spec"]]["edges"].add((r["from_label"], r["from_name"], r["to_label"], r["to_name"]))
        return found

    async def leftovers(self, spec_id: str) -> dict:
        driver, collection = self._stores.neo4j, self._settings.qdrant_collection

        async def one(query: str) -> int:
            records, _, _ = await driver.execute_query(query, s=spec_id)
            return records[0]["c"]

        names = "($s IN coalesce({v}.sources, []) OR $s IN coalesce({v}.spec_ids, []))"
        of_spec = models.Filter(must=[models.FieldCondition(key="spec_id", match=models.MatchValue(value=spec_id))])
        users, _, _ = await driver.execute_query(
            "MATCH (n:Database_Table {id: 'db_table:users'}) RETURN n.valid_to IS NULL AS open, n.spec_ids AS specs"
        )
        return {
            "nodes": await one(f"MATCH (n) WHERE {names.format(v='n')} RETURN count(n) AS c"),
            "relationships": await one(f"MATCH ()-[r]->() WHERE {names.format(v='r')} RETURN count(r) AS c"),
            "source_nodes": await one("MATCH (s:Source {id: $s}) RETURN count(s) AS c"),
            "points": (await self._stores.qdrant.count(collection, count_filter=of_spec, exact=True)).count,
            "users_table_open": bool(users and users[0]["open"]),
            "users_table_specs": users[0]["specs"] if users else [],
        }


class PostgresAdmin:
    """On the stores' pool, whose search_path is `schema`."""

    def __init__(self, stores, *, schema: str) -> None:
        self._stores, self._schema = stores, schema

    async def wipe(self) -> None:
        await self._stores.pg.execute(f'DROP SCHEMA IF EXISTS "{self._schema}" CASCADE')
        await ensure_all(self._stores)

    async def stated(self) -> dict[str, dict[str, set]]:
        found: dict[str, dict[str, set]] = defaultdict(lambda: {"nodes": set(), "edges": set()})
        for r in await self._stores.pg.fetch(_SQL_STATED.format(s=self._schema)):
            found[r["spec"]]["nodes"].add((r["label"], r["name"]))
        for r in await self._stores.pg.fetch(_SQL_STATED_EDGES.format(s=self._schema)):
            found[r["spec"]]["edges"].add((r["from_label"], r["from_name"], r["to_label"], r["to_name"]))
        return found

    async def leftovers(self, spec_id: str) -> dict:
        row = await self._stores.pg.fetchrow(_SQL_LEFTOVERS.format(s=self._schema), spec_id)
        return {**dict(row), "users_table_specs": list(row["users_table_specs"])}


def models_of(s, settings) -> dict:
    """The graph extractor and the embedder ingest_revision needs, on the services' OpenAI client."""
    return {
        "extractor": GraphExtractor(
            s.openai,
            model=settings.llm_model,
            prompt=load_prompt("graph_extraction"),
            reasoning_effort=settings.llm_reasoning_effort,
        ),
        "embedder": EmbeddingService(
            s.openai, model=settings.embedding_model, dimensions=settings.embedding_dimensions
        ),
    }


async def restore_mock_data(s, settings) -> None:
    """The dev stores of the services' backend back to mock_data (the eval and the scale bench end with it)."""
    log.info("restoring the %s dev stores to mock_data", settings.memory_backend)
    await admin_of(s.stores, settings).wipe()
    await ingest_revision(revision_files("rev1", {}, []).values(), [], stores=s.stores, **models_of(s, settings))


def admin_of(stores, settings) -> StoreAdmin:
    if stores.backend == "postgres":
        return PostgresAdmin(stores, schema=settings.postgres_schema)
    return QdrantNeo4jAdmin(stores, settings)


async def ensure_all(stores) -> None:
    await stores.vectors.ensure()
    await stores.documents.ensure()
    await stores.graph.ensure()


def matches(entities: set[tuple[str, str]], label: str, pattern: str) -> bool:
    return any(lbl == label and re.search(pattern, name) for lbl, name in entities)


def edge_matches(edges: set[tuple[str, str, str, str]], end_a: list[str], end_b: list[str]) -> bool:
    """An edge between the two labelled ends, in either direction, of any relationship type."""

    def end(label: str, name: str, wanted: list[str]) -> bool:
        return label == wanted[0] and re.search(wanted[1], name) is not None

    return any(
        (end(fl, fn, end_a) and end(tl, tn, end_b)) or (end(fl, fn, end_b) and end(tl, tn, end_a))
        for fl, fn, tl, tn in edges
    )


def check_labels(specs: dict, before: dict, after: dict) -> list[dict]:
    rows = []
    empty = {"nodes": set(), "edges": set()}
    for spec, groups in specs.items():
        was_stated, now_stated = before.get(spec, empty), after.get(spec, empty)
        for kind in ("removed", "added", "kept"):
            for entity in groups.get(kind, []):
                was = matches(was_stated["nodes"], entity["label"], entity["pattern"])
                now = matches(now_stated["nodes"], entity["label"], entity["pattern"])
                rows.append({"spec": spec, "level": "node", "kind": kind, **entity, "before": was, "after": now})
            for edge in groups.get("edges", {}).get(kind, []):
                was = edge_matches(was_stated["edges"], edge["from"], edge["to"])
                now = edge_matches(now_stated["edges"], edge["from"], edge["to"])
                label = f"{edge['from'][0]} {edge['from'][1]} — {edge['to'][0]} {edge['to'][1]}"
                rows.append(
                    {
                        "spec": spec,
                        "level": "edge",
                        "kind": kind,
                        "label": label,
                        "pattern": "",
                        "before": was,
                        "after": now,
                    }
                )
    return rows


def judge(results, q: dict) -> dict:
    texts = ["\n".join([*r.headings, r.text]).lower() for r in results]
    hit = not q.get("expect_any") or any(e.lower() in t for e in q["expect_any"] for t in texts)
    clean = not any(e.lower() in t for e in q.get("expect_none", []) for t in texts)
    absent = not any(s in r.spec_ids for s in q.get("expect_spec_absent", []) for r in results)
    absent = absent and all(any(s in r.spec_ids for r in results) for s in q.get("expect_spec_present", []))
    revisions = True
    if "expect_revision" in q:  # the vector results that hold the expected answer: one must come from that revision
        holding = [
            r
            for r, t in zip(results, texts, strict=True)
            if r.source == "vector" and any(e.lower() in t for e in q.get("expect_any", []))
        ]
        revisions = any(r.revision == q["expect_revision"] for r in holding)
    return {
        "id": q["id"],
        "as_of": q["as_of"],
        "control": bool(q.get("ask_after")),
        "ok": hit and clean and absent and revisions,
        "hit": hit,
        "clean": clean,
        "spec_absent": absent,
        "revision_ok": revisions,
        "results": [
            {"source": r.source, "spec_ids": r.spec_ids, "revision": r.revision, "text": r.text[:200]} for r in results
        ],
    }


async def leftovers(driver, qdrant, collection: str, spec_id: str) -> dict:
    async def one(query: str) -> int:
        records, _, _ = await driver.execute_query(query, s=spec_id)
        return records[0]["c"]

    names = "($s IN coalesce({v}.sources, []) OR $s IN coalesce({v}.spec_ids, []))"
    of_spec = models.Filter(must=[models.FieldCondition(key="spec_id", match=models.MatchValue(value=spec_id))])
    users, _, _ = await driver.execute_query(
        "MATCH (n:Database_Table {id: 'db_table:users'}) RETURN n.valid_to IS NULL AS open, n.spec_ids AS specs"
    )
    return {
        "nodes": await one(f"MATCH (n) WHERE {names.format(v='n')} RETURN count(n) AS c"),
        "relationships": await one(f"MATCH ()-[r]->() WHERE {names.format(v='r')} RETURN count(r) AS c"),
        "source_nodes": await one("MATCH (s:Source {id: $s}) RETURN count(s) AS c"),
        "points": (await qdrant.count(collection, count_filter=of_spec, exact=True)).count,
        "users_table_open": bool(users and users[0]["open"]),
        "users_table_specs": users[0]["specs"] if users else [],
    }


def label_metrics(rows: list[dict]) -> dict:
    """Invalidation recall over the removals that existed before, wrong closes among the kept, additions found."""
    removed = [r for r in rows if r["kind"] == "removed" and r["before"]]
    kept = [r for r in rows if r["kind"] == "kept" and r["before"]]
    added = [r for r in rows if r["kind"] == "added"]
    missing = [r for r in rows if r["kind"] in ("removed", "kept") and not r["before"]]
    return {
        "invalidation_recall": sum(not r["after"] for r in removed) / len(removed) if removed else None,
        "removed_with_baseline": len(removed),
        "kept_with_baseline": len(kept),
        "kept_wrongly_closed": [
            f"{r['revision']} {r['spec']} {r['label']} {r['pattern']}" for r in kept if not r["after"]
        ],
        "added_found": f"{sum(r['after'] for r in added)}/{len(added)}",
        "missing_before": [f"{r['revision']} {r['spec']} {r['kind']} {r['label']} {r['pattern']}" for r in missing],
    }


def summarize(report: dict) -> dict:
    nodes = label_metrics([r for r in report["labels"] if r["level"] == "node"])
    edges = label_metrics([r for r in report["labels"] if r["level"] == "edge"])
    temporal = [q for q in report["questions"] if not q["control"]]
    controls = [q for q in report["questions"] if q["control"]]
    answered = sum(q["ok"] for q in temporal)
    gone = report["delete"]
    # SPC-4 never changes: rev2 may only send the model the chunks rev1 skipped (a skipped chunk is retried), and close
    # nothing
    first = report["revisions"]["rev1"]["graph"].get("SPC-4", {})
    unchanged = report["revisions"]["rev2"]["graph"].get("SPC-4", {})
    resent = unchanged.get("extracted", -1) + unchanged.get("skipped", 0)

    def at_least(value, floor):
        return value is not None and value >= floor

    checks = {
        "edge invalidation recall >= 0.95": at_least(edges["invalidation_recall"], 0.95),
        "0 kept edges wrongly closed": not edges["kept_wrongly_closed"],
        "entity invalidation recall >= 0.95": at_least(nodes["invalidation_recall"], 0.95),
        "0 kept entities wrongly closed": not nodes["kept_wrongly_closed"],
        "temporal questions >= 9/10": answered >= 0.9 * len(temporal),
        "controls pass (a question that can fail does)": bool(controls) and all(q["ok"] for q in controls),
        "deleted spec leaves nothing": (
            gone["nodes"] == gone["relationships"] == gone["source_nodes"] == gone["points"] == 0
        ),
        "shared users table survives": gone["users_table_open"] and "SPC-5" not in gone["users_table_specs"],
        "unchanged SPC-4 not extracted again": (
            resent == first.get("skipped") and unchanged.get("removed") == 0 and unchanged.get("closed") == 0
        ),
    }
    return {
        "edges": edges,
        "entities": nodes,
        "questions": f"{answered}/{len(temporal)}",
        "controls": f"{sum(q['ok'] for q in controls)}/{len(controls)}",
        "checks": checks,
        "pass": all(checks.values()),
    }


async def ask(s, questions: list[dict], times: dict[str, datetime]) -> list[dict]:
    judged = []
    for q in questions:
        results = await s.retriever.search(q["question"], as_of=times[q["as_of"]], access=Access.everything())
        judged.append(judge(results, q))
    return judged


async def main(labels: dict, questions: list[dict], backend: str | None) -> dict:
    settings = get_settings()
    if backend:
        settings = settings.model_copy(update={"memory_backend": backend})
    require_local(settings)
    report: dict = {"backend": settings.memory_backend, "revisions": {}, "labels": [], "questions": [], "delete": {}}
    async with services(settings) as s:
        stores = s.stores
        admin = admin_of(stores, settings)
        deps = {"stores": stores, **models_of(s, settings)}
        await admin.wipe()
        try:
            times: dict[str, datetime] = {}
            files: dict[str, Path] = {}
            before: dict = {}
            for name in REVISIONS:
                spec = labels.get(name) or {}
                deleted = spec.get("delete", [])
                files = revision_files(name, files, deleted)
                log.info("%s: %s", name, ", ".join(sorted(files)))
                report["revisions"][name] = await ingest_revision(files.values(), deleted, **deps)
                times[name] = datetime.now(UTC)
                after = await admin.stated()
                report["labels"] += [
                    {"revision": name, **row} for row in check_labels(spec.get("specs", {}), before, after)
                ]
                before = after
                report["questions"] += await ask(s, [q for q in questions if q.get("ask_after") == name], times)
            report["questions"] += await ask(s, [q for q in questions if not q.get("ask_after")], times)
            report["delete"] = await admin.leftovers("SPC-5")
            report["summary"] = summarize(report)
        finally:  # whatever happened, the dev stores go back to mock_data
            await restore_mock_data(s, settings)
    return report


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--wipe", action="store_true", help="required: the run deletes the dev stores")
    parser.add_argument("--out", type=Path, default=Path("../evidence/poc-a/eval.json"))
    parser.add_argument("--backend", choices=["qdrant-neo4j", "postgres"], help="default: MEMORY_BACKEND")
    args = parser.parse_args()
    if not args.wipe:
        raise SystemExit("this deletes the dev memory stores of the backend; pass --wipe to go on")
    labels = yaml.safe_load((DATA / "labels.yaml").read_text(encoding="utf-8"))
    questions = yaml.safe_load((DATA / "questions.yaml").read_text(encoding="utf-8"))
    report = asyncio.run(main(labels, questions, args.backend))
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(report, ensure_ascii=False, indent=2, default=str) + "\n", encoding="utf-8")
    print(json.dumps(report["summary"], ensure_ascii=False, indent=2))
    raise SystemExit(0 if report["summary"]["pass"] else 1)
