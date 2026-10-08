"""Extract a knowledge graph from SDD Markdown files with gpt-4o-mini and merge it into Neo4j (issue 1.3).

Usage (PATH is a Markdown file or a directory of them; default: mock_data):
  in the ai-backend container:  docker compose exec ai-backend python -m scripts.ingest_sdd_to_graph [PATH ...]
  from ai/backend:       uv run --env-file ../.env python -m scripts.ingest_sdd_to_graph [PATH ...]
Running it again is safe: nodes and relationships are MERGEd. Chunks the model answers badly are logged and skipped.
"""

import argparse
import asyncio
import logging
import time
from pathlib import Path

from neo4j import AsyncGraphDatabase

from cyberos_ai.core.config import get_settings
from cyberos_ai.core.prompts import load_prompt
from cyberos_ai.infrastructure.neo4j import Neo4jService
from cyberos_ai.infrastructure.openai_client import build_openai_client
from cyberos_ai.services.graph_extraction import GraphExtractor
from cyberos_ai.services.graph_ingestion import ingest_graph
from cyberos_ai.services.ingestion import load_chunks

log = logging.getLogger("ingest_graph")


async def main(paths: list[Path]) -> None:
    settings = get_settings()
    chunks = [chunk for path in paths for chunk in load_chunks(path)]
    openai_client = build_openai_client(settings)
    auth = (settings.neo4j_user, settings.neo4j_password.get_secret_value())
    extractor = GraphExtractor(
        openai_client,
        model=settings.llm_model,
        prompt=load_prompt("graph_extraction"),
        reasoning_effort=settings.llm_reasoning_effort,
    )
    started = time.perf_counter()
    try:
        async with AsyncGraphDatabase.driver(settings.neo4j_uri, auth=auth) as driver:
            store = Neo4jService(driver)
            await store.ensure_constraints()
            report = await ingest_graph(chunks, extractor=extractor, store=store)
    finally:
        await openai_client.close()
    log.info(
        "%d files, %d chunks: %d stored, %d skipped in %.1fs",
        len(paths),
        report.chunks,
        report.stored,
        report.skipped,
        time.perf_counter() - started,
    )


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("paths", nargs="*", type=Path, default=[Path("mock_data")])
    markdown_files = sorted({f for p in parser.parse_args().paths for f in (p.glob("*.md") if p.is_dir() else [p])})
    if not markdown_files:
        raise SystemExit("no Markdown files given")
    asyncio.run(main(markdown_files))
