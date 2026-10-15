"""PoC-A evaluation (#297): three revisions of the mock specs through the temporal memory, measured.

rev1 = mock_data; rev2 and rev3 = the files of poc/temporal/revN over the previous revision, minus the specs labels.yaml
deletes. Each revision is ingested into Qdrant and Neo4j at its own time, with the real local models. Then:
- labels.yaml: which entities each spec must stop, start or keep stating (invalidation recall, wrong closes);
- questions.yaml: ten questions asked for the time of a revision (as_of), judged on the top-5 search results;
- the deleted spec leaves no point, node, relationship or Source that names it, and the users table it shared stays.

WIPES the dev Qdrant collections and the whole Neo4j graph (local hosts only), and ingests mock_data again at the end.
Usage, from ai/backend, with the dev stack, Ollama and the re-ranker running:
  uv run --env-file ../.env python -m scripts.poc_temporal_eval --wipe [--out ../evidence/poc-a/eval.json]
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
from urllib.parse import urlparse

import yaml
from neo4j import AsyncGraphDatabase
from qdrant_client import models

from cyberos_ai.bootstrap import services
from cyberos_ai.core.config import get_settings
from cyberos_ai.core.prompts import load_prompt
from cyberos_ai.infrastructure.neo4j import Neo4jService
from cyberos_ai.infrastructure.qdrant import ensure_collection
from cyberos_ai.services.embedding import EmbeddingService
from cyberos_ai.services.graph_extraction import GraphExtractor
from cyberos_ai.services.graph_ingestion import ingest_graph_revision
from cyberos_ai.services.ingestion import delete_source_chunks, ingest_documents, load_source

log = logging.getLogger("poc_temporal_eval")
DATA = Path("poc/temporal")
MOCK = Path("mock_data")
REVISIONS = ["rev1", "rev2", "rev3"]
LOCAL_HOSTS = {"localhost", "127.0.0.1", "vector-db", "graph-db", "qdrant", "neo4j"}

_STATED = """
MATCH (n) WHERE n.valid_to IS NULL AND NOT n:Source
UNWIND n.asserted_by AS a
RETURN DISTINCT split(a, '#')[0] AS spec, labels(n)[0] AS label, n.name AS name
"""


def require_local(settings) -> None:
    hosts = {urlparse(settings.qdrant_url).hostname, urlparse(settings.neo4j_uri).hostname}
    if not hosts <= LOCAL_HOSTS:
        raise SystemExit(f"refusing to wipe stores that are not local: {sorted(hosts)}")


def revision_files(name: str, previous: dict[str, Path], deleted: list[str]) -> dict[str, Path]:
    files = dict(previous) if previous else {p.name: p for p in sorted(MOCK.glob("*.md"))}
    overlay = DATA / name
    if overlay.is_dir():
        files |= {p.name: p for p in sorted(overlay.glob("*.md"))}
    return {n: p for n, p in files.items() if load_source(p)[0].source_id not in deleted}


async def wipe(s, driver, settings) -> None:
    for name in (settings.qdrant_collection, settings.documents_collection):
        if await s.qdrant.collection_exists(name):
            await s.qdrant.delete_collection(name)
    await ensure_collection(s.qdrant, settings.qdrant_collection, settings.embedding_dimensions)
    await s.tool_context.documents.ensure()
    await driver.execute_query("MATCH (n) DETACH DELETE n")


async def ingest_revision(files, deleted, *, s, store, extractor, embedder, settings) -> dict:
    now = datetime.now(UTC)
    for spec_id in deleted:
        await store.delete_source(spec_id, observed_at=now)
        await delete_source_chunks(s.qdrant, settings.qdrant_collection, spec_id)
        await s.tool_context.documents.delete(spec_id)
    vector = await ingest_documents(
        list(files),
        embedder=embedder,
        qdrant=s.qdrant,
        collection=settings.qdrant_collection,
        documents=s.tool_context.documents,
        observed_at=now,
    )
    graph = {}
    for path in files:
        source, chunks = load_source(path)
        report = await ingest_graph_revision(source, chunks, extractor=extractor, store=store, observed_at=now)
        graph[source.source_id] = asdict(report)
    return {"observed_at": now.isoformat(), "vector": asdict(vector), "graph": graph}


async def stated(driver) -> dict[str, set[tuple[str, str]]]:
    records, _, _ = await driver.execute_query(_STATED)
    found: dict[str, set[tuple[str, str]]] = defaultdict(set)
    for r in records:
        found[r["spec"]].add((r["label"], r["name"]))
    return found


def matches(entities: set[tuple[str, str]], label: str, pattern: str) -> bool:
    return any(lbl == label and re.search(pattern, name) for lbl, name in entities)


def check_labels(specs: dict, before: dict, after: dict) -> list[dict]:
    rows = []
    for spec, groups in specs.items():
        for kind in ("removed", "added", "kept"):
            for entity in groups.get(kind, []):
                was = matches(before.get(spec, set()), entity["label"], entity["pattern"])
                now = matches(after.get(spec, set()), entity["label"], entity["pattern"])
                rows.append({"spec": spec, "kind": kind, **entity, "before": was, "after": now})
    return rows


def judge(results, q: dict) -> dict:
    texts = ["\n".join([*r.headings, r.text]).lower() for r in results]
    hit = not q.get("expect_any") or any(e.lower() in t for e in q["expect_any"] for t in texts)
    clean = not any(e.lower() in t for e in q.get("expect_none", []) for t in texts)
    absent = not any(s in r.spec_ids for s in q.get("expect_spec_absent", []) for r in results)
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


def summarize(report: dict) -> dict:
    labels = report["labels"]
    removed = [r for r in labels if r["kind"] == "removed" and r["before"]]
    kept = [r for r in labels if r["kind"] == "kept" and r["before"]]
    added = [r for r in labels if r["kind"] == "added"]
    missing = [r for r in labels if r["kind"] in ("removed", "kept") and not r["before"]]
    recall = sum(not r["after"] for r in removed) / len(removed) if removed else None
    wrongly_closed = [f"{r['spec']} {r['label']} {r['pattern']}" for r in kept if not r["after"]]
    answered = sum(q["ok"] for q in report["questions"])
    gone = report["delete"]
    # SPC-4 never changes: rev2 may only send the model the chunks rev1 skipped (a skipped chunk is retried), and close
    # nothing
    first = report["revisions"]["rev1"]["graph"].get("SPC-4", {})
    unchanged = report["revisions"]["rev2"]["graph"].get("SPC-4", {})
    resent = unchanged.get("extracted", -1) + unchanged.get("skipped", 0)
    checks = {
        "invalidation recall >= 0.95": recall is not None and recall >= 0.95,
        "0 kept entities wrongly closed": not wrongly_closed,
        "temporal questions >= 9/10": answered >= 9,
        "deleted spec leaves nothing": (
            gone["nodes"] == gone["relationships"] == gone["source_nodes"] == gone["points"] == 0
        ),
        "shared users table survives": gone["users_table_open"] and "SPC-5" not in gone["users_table_specs"],
        "unchanged SPC-4 not extracted again": (
            resent == first.get("skipped") and unchanged.get("removed") == 0 and unchanged.get("closed") == 0
        ),
    }
    return {
        "invalidation_recall": recall,
        "removed_labels_with_baseline": len(removed),
        "kept_wrongly_closed": wrongly_closed,
        "added_found": f"{sum(r['after'] for r in added)}/{len(added)}",
        "labels_missing_before": [f"{r['spec']} {r['kind']} {r['label']} {r['pattern']}" for r in missing],
        "questions": f"{answered}/{len(report['questions'])}",
        "checks": checks,
        "pass": all(checks.values()),
    }


async def main(labels: dict, questions: list[dict]) -> dict:
    settings = get_settings()
    require_local(settings)
    auth = (settings.neo4j_user, settings.neo4j_password.get_secret_value())
    report: dict = {"revisions": {}, "labels": [], "questions": [], "delete": {}}
    async with services(settings) as s, AsyncGraphDatabase.driver(settings.neo4j_uri, auth=auth) as driver:
        store = Neo4jService(driver)
        extractor = GraphExtractor(
            s.openai,
            model=settings.llm_model,
            prompt=load_prompt("graph_extraction"),
            reasoning_effort=settings.llm_reasoning_effort,
        )
        embedder = EmbeddingService(s.openai, model=settings.embedding_model, dimensions=settings.embedding_dimensions)
        deps = {"s": s, "store": store, "extractor": extractor, "embedder": embedder, "settings": settings}
        await wipe(s, driver, settings)
        await store.ensure_constraints()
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
            after = await stated(driver)
            report["labels"] += [
                {"revision": name, **row} for row in check_labels(spec.get("specs", {}), before, after)
            ]
            before = after
        for q in questions:
            results = await s.retriever.search(q["question"], as_of=times[q["as_of"]])
            report["questions"].append(judge(results, q))
        report["delete"] = await leftovers(driver, s.qdrant, settings.qdrant_collection, "SPC-5")
        report["summary"] = summarize(report)
        log.info("restoring the dev stores to mock_data")
        await wipe(s, driver, settings)
        await store.ensure_constraints()
        await ingest_revision(revision_files("rev1", {}, []).values(), [], **deps)
    return report


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--wipe", action="store_true", help="required: the run deletes the dev stores")
    parser.add_argument("--out", type=Path, default=Path("../evidence/poc-a/eval.json"))
    args = parser.parse_args()
    if not args.wipe:
        raise SystemExit("this deletes the dev Qdrant collections and the Neo4j graph; pass --wipe to go on")
    labels = yaml.safe_load((DATA / "labels.yaml").read_text(encoding="utf-8"))
    questions = yaml.safe_load((DATA / "questions.yaml").read_text(encoding="utf-8"))
    report = asyncio.run(main(labels, questions))
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(report, ensure_ascii=False, indent=2, default=str) + "\n", encoding="utf-8")
    print(json.dumps(report["summary"], ensure_ascii=False, indent=2))
    raise SystemExit(0 if report["summary"]["pass"] else 1)
