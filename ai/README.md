# CyberOS AI core

AI memory, agent and chat services for the epics #266–#269. Backend: FastAPI (Python 3.11, `uv`) in `backend/`.

## Run

```sh
cp .env.example .env          # fill OPENAI_API_KEY; never commit .env
docker compose up -d          # api on :8000 (Swagger UI at /docs), Qdrant on :6333 (dashboard at /dashboard)
curl -X POST localhost:8000/api/v1/system/init-db   # creates the sdd_specs collection (idempotent)
```

Ingest the SDD Markdown files of `backend/mock_data` (or another directory) into Qdrant; safe to run again:

```sh
docker compose exec api python -m scripts.ingest_sdd_to_vector [SOURCE_DIR]
```

Each file needs an `id:` in its frontmatter (the file name is used otherwise). Chunks are split on `#`/`##`/`###`,
at most 800 tokens each; tables and code blocks are never cut.

Extract the knowledge graph (gpt-4o-mini, Structured Outputs) into Neo4j; also safe to run again:

```sh
docker compose exec api python -m scripts.setup_neo4j                  # uniqueness constraints on id
docker compose exec api python -m scripts.ingest_sdd_to_graph [PATH ...]  # files or directories; default mock_data
```

Neo4j Browser: http://localhost:7474 (user `neo4j`, password `NEO4J_PASSWORD` from `.env`); try `MATCH (n) RETURN n`.
The extraction prompt is `backend/prompts/graph_extraction.yaml`; the ontology (labels `Spec`, `Feature`,
`Database_Table`, `API_Endpoint`, `Role`; relations `DEFINES`, `CALLS`, `MODIFIES`, `DEPENDS_ON`) is enforced by
`backend/cyberos_ai/services/graph_models.py`. A chunk the model answers badly is logged as a warning and skipped.

Search both memories (issue 1.4). Qdrant and Neo4j are queried concurrently, results are re-ranked by
`BAAI/bge-reranker-v2-m3` (the `reranker` service), scores below 0.3 dropped, the best 5 returned with their `spec_ids`:

```sh
curl -X POST localhost:8000/api/v1/memory/search -H 'content-type: application/json' \
  -d '{"query": "API gửi mail đăng ký ảnh hưởng đến bảng nào?"}'
```

The re-ranker needs about 3 GB of memory: give Docker Desktop at least 8 GB (Settings → Resources → Memory), or the
`reranker` container is killed (exit code 137) and searches answer 503 `RERANKER_UNAVAILABLE`. On Apple Silicon set
`TEI_IMAGE_TAG=cpu-arm64-1.9` in `.env`. The first start downloads the model (about 2.2 GB) into a volume.

The api container validates its settings before starting: a missing, empty or misspelled required variable stops it
with a pydantic `ValidationError` (`docker compose logs api`).

## Develop

```sh
cd backend
uv sync
uv run --env-file ../.env pytest   # the Neo4j tests skip without NEO4J_URI / NEO4J_PASSWORD
uv run ruff check . && uv run ruff format --check .
```
