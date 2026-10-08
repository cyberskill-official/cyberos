"""Ingest SDD Markdown files into Qdrant (issue 1.2).

Usage (SOURCE_DIR defaults to mock_data):
  in the ai-backend container:  docker compose exec ai-backend python -m scripts.ingest_sdd_to_vector [SOURCE_DIR]
  from ai/backend:       uv run --env-file ../.env python -m scripts.ingest_sdd_to_vector [SOURCE_DIR]
Running it again is safe: points are upserted by (spec_id, chunk_index) and stale chunks are removed.
"""

import argparse
import asyncio
import logging
import time
from pathlib import Path

from qdrant_client import AsyncQdrantClient

from cyberos_ai.core.config import get_settings
from cyberos_ai.infrastructure.document_store import DocumentStore
from cyberos_ai.infrastructure.openai_client import build_openai_client
from cyberos_ai.infrastructure.qdrant import ensure_collection
from cyberos_ai.services.embedding import EmbeddingService
from cyberos_ai.services.ingestion import ingest_documents

log = logging.getLogger("ingest")


async def main(paths: list[Path]) -> None:
    settings = get_settings()
    openai_client = build_openai_client(settings)
    qdrant = AsyncQdrantClient(url=settings.qdrant_url)
    embedder = EmbeddingService(openai_client, model=settings.embedding_model, dimensions=settings.embedding_dimensions)
    started = time.perf_counter()
    try:
        await ensure_collection(qdrant, settings.qdrant_collection, settings.embedding_dimensions)
        documents = DocumentStore(qdrant, collection=settings.documents_collection)
        await documents.ensure()
        report = await ingest_documents(
            paths, embedder=embedder, qdrant=qdrant, collection=settings.qdrant_collection, documents=documents
        )
        total = (await qdrant.count(settings.qdrant_collection, exact=True)).count
    finally:
        await qdrant.close()
        await openai_client.close()
    log.info(
        "ingested %d documents, %d chunks in %.1fs; collection %s now holds %d points",
        report.documents,
        report.chunks,
        time.perf_counter() - started,
        settings.qdrant_collection,
        total,
    )


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("source", nargs="?", type=Path, default=Path("mock_data"))
    source = parser.parse_args().source
    markdown_files = sorted(source.glob("*.md"))
    if not markdown_files:
        raise SystemExit(f"no Markdown files in {source}")
    asyncio.run(main(markdown_files))
