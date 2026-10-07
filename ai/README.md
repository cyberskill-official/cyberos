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

The api container validates its settings before starting: a missing, empty or misspelled required variable stops it
with a pydantic `ValidationError` (`docker compose logs api`).

## Develop

```sh
cd backend
uv sync
uv run pytest
uv run ruff check . && uv run ruff format --check .
```
