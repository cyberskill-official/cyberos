"""PoC-A (#297): p50 and p95 of HybridRetriever.search over the golden-dataset questions, as JSON.

The baseline for "the temporal memory adds at most 100 ms at p95". Runs the real retriever: local models, the memory
stores and the re-ranker must be up. --backend overrides MEMORY_BACKEND (PoC-A2).
Usage, from ai/backend:
  uv run --env-file ../.env python -m scripts.poc_latency [--runs 3] [--backend qdrant-neo4j|postgres] [--out FILE]
"""

import argparse
import asyncio
import csv
import json
import statistics
import time
from pathlib import Path

from cyberos_ai.bootstrap import services
from cyberos_ai.core.access import Access
from cyberos_ai.core.config import get_settings

DATASET = Path("qa_golden_dataset.csv")


def questions(path: Path) -> list[str]:
    with path.open(encoding="utf-8-sig", newline="") as f:
        return [row["Question"] for row in csv.DictReader(f)]


def percentile(values: list[float], fraction: float) -> float:
    ordered = sorted(values)
    return ordered[min(len(ordered) - 1, round(fraction * (len(ordered) - 1)))]


async def main(runs: int, backend: str | None) -> dict:
    asked = questions(DATASET)
    timings: list[float] = []
    settings = get_settings()
    if backend:
        settings = settings.model_copy(update={"memory_backend": backend})
    async with services(settings) as s:
        await s.retriever.search(asked[0], access=Access.everything())  # loading the models is not search time
        for _ in range(runs):
            for question in asked:
                started = time.perf_counter()
                await s.retriever.search(question, access=Access.everything())
                timings.append((time.perf_counter() - started) * 1000)
    return {
        "backend": settings.memory_backend,
        "searches": len(timings),
        "p50_ms": round(statistics.median(timings)),
        "p95_ms": round(percentile(timings, 0.95)),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--runs", type=int, default=3)
    parser.add_argument("--out", type=Path)
    parser.add_argument("--backend", choices=["qdrant-neo4j", "postgres"], help="default: MEMORY_BACKEND")
    args = parser.parse_args()
    text = json.dumps(asyncio.run(main(args.runs, args.backend)), indent=2)
    print(text)
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(text + "\n", encoding="utf-8")
