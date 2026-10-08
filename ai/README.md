# CyberOS AI core

AI memory, agent and chat services for the epics #266–#269. Backend: FastAPI (Python 3.11, `uv`) in `backend/`.

## Run

```sh
cp .env.example .env          # fill OPENAI_API_KEY; never commit .env
docker compose up -d          # api on :8000 (Swagger UI at /docs), Qdrant on :6333 (dashboard at /dashboard)
TOKEN=$(docker compose exec -T api python -m scripts.dev_token)   # every API call needs a token (see below)
curl -X POST localhost:8000/api/v1/system/init-db -H "Authorization: Bearer $TOKEN"   # sdd_specs collection, idempotent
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
`BAAI/bge-reranker-v2-m3`, scores below 0.3 dropped, the best 5 returned with their `spec_ids`. Every call needs a
Supabase access token; locally, `scripts.dev_token` mints one from the local `SUPABASE_JWT_SECRET` (as above):

```sh
curl -X POST localhost:8000/api/v1/memory/search -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"query": "API gửi mail đăng ký ảnh hưởng đến bảng nào?"}'
```

The re-ranker is a separate service with the TEI `/rerank` API. On CPU it takes about 4 s per pair, so during
development on a Mac run it on the GPU (first start downloads the model, about 2.2 GB):

```sh
cd backend && uv run --group local-reranker python -m scripts.local_reranker   # port 8081
```

The CPU container stays available with `docker compose --profile cpu-reranker up -d` (port 8080). Which re-ranker
production uses (a GPU server or Cohere Rerank) is open on #266. Each search logs its stage timings:
`[HybridRetriever] semantic … ms, relational … ms, rerank … ms, total … ms`.

Chat with the agent (epics #267–#268): `POST /api/v1/chat` answers once done; `POST /api/v1/chat/stream` streams
the answer as Server-Sent Events, one JSON object per event: `status` (what the agent is doing, sent first),
`text_delta`, `reset` (drop the text streamed so far: it was a draft), `error` and `done`. Closing the connection
cancels the run (`Client disconnected. Cancelling LLM run...` in the log) and keeps the question with the text shown.
Both take an `effort` per question, chosen in the chat as Nhanh / Kỹ / Rất kỹ: `low` (default) allows 5 tool calls
(as agreed on #266); `medium` 10 and `high` 20, and these first pick the relevant specs from the catalog (one LLM
call, `prompts/spec_selection.yaml`) and read them whole (node `Spec_Reader`) before the agent thinks.
`AGENT_MAX_TOOL_CALLS` (default 20) caps every effort. `LLM_MODEL_THOROUGH` (optional) answers `high` with another
model, e.g. `qwen3:14b` thinking (`ollama pull qwen3:14b`): slower, minutes per question, but it reasons far better.
`GET /api/v1/specs/{spec_id}` returns the card a citation badge shows (title, owner, status). The chat UI is in
`frontend/` (see its README).

```sh
curl -N -X POST localhost:8000/api/v1/chat/stream -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"session_id": "demo", "message": "Khi nhận IPN từ VNPay, hệ thống chống xử lý trùng như thế nào?"}'
```

The api container validates its settings before starting: a missing, empty or misspelled required variable stops it
with a pydantic `ValidationError` (`docker compose logs api`).

## Develop

```sh
cd backend
uv sync
uv run --env-file ../.env pytest   # the Neo4j tests skip without NEO4J_URI / NEO4J_PASSWORD
uv run ruff check . && uv run ruff format --check .
```
