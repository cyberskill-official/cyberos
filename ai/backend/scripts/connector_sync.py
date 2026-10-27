"""Sync a connector into the memory (PoC-B, #297): documents with their ACLs, removals, memberships.

Usage:  uv run --env-file ../.env python -m scripts.connector_sync [--root fixtures/poc_b] [--graph]
Needs MEMORY_BACKEND=postgres (ACLs other than public). --graph also extracts the graph with the local LLM (slow).
"""

import argparse
import asyncio
import json
import logging
import time
from dataclasses import asdict
from pathlib import Path

from cyberos_ai.bootstrap import services
from cyberos_ai.connectors.fixture import FixtureConnector
from cyberos_ai.connectors.sync import run_sync
from cyberos_ai.core.config import get_settings
from cyberos_ai.core.prompts import load_prompt
from cyberos_ai.services.graph_extraction import GraphExtractor

DEFAULT_ROOT = Path(__file__).parents[1] / "fixtures" / "poc_b"


async def main(root: Path, graph: bool) -> None:
    settings = get_settings()
    async with services(settings) as built:
        await built.stores.vectors.ensure()
        extractor = (
            GraphExtractor(
                built.openai,
                model=settings.llm_model,
                prompt=load_prompt("graph_extraction"),
                reasoning_effort=settings.llm_reasoning_effort,
            )
            if graph
            else None
        )
        started = time.perf_counter()
        report = await run_sync(
            FixtureConnector(root),
            embedder=built.retriever._embedder,
            vectors=built.stores.vectors,
            documents=built.stores.documents,
            identities=built.identities,
            cache=built.cache,
            graph=built.stores.graph if graph else None,
            extractor=extractor,
        )
    summary = {**asdict(report.ingest), "members_changed": report.members_changed, "cursor": report.cursor}
    print(json.dumps(summary | {"seconds": round(time.perf_counter() - started, 1)}, ensure_ascii=False))


if __name__ == "__main__":
    logging.basicConfig(level=logging.WARNING, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    logging.getLogger("cyberos_ai").setLevel(logging.INFO)
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--root", type=Path, default=DEFAULT_ROOT)
    parser.add_argument("--graph", action="store_true")
    options = parser.parse_args()
    asyncio.run(main(options.root, options.graph))
