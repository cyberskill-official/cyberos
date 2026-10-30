# CyberOS AI core

AI memory, agent and chat services for the epics #266–#269. Backend: FastAPI (Python 3.11, `uv`) in `backend/`,
chat UI: Next.js in `frontend/`.

Docs (issue 4.4): [architecture](docs/architecture.md) (components, a chat turn, ingestion, deployment),
[add a tool](docs/add-a-tool.md) (step by step, with a Hello World tool), [prompt dictionary](docs/prompts.md)
(every prompt, for PO/SA), and [handover](docs/handover.md) (accounts, settings, runbook, backup, Langfuse, evaluation).

## Run

### Quickstart (1-Click B4 Stack: PostgreSQL + pgvector + Redis)

For instant zero-config onboarding (PoC-D, DEC-116), run the quickstart script from `ai/`:

```sh
./scripts/quickstart.sh
```

This single command automatically:
1. Generates `ai/.env` from `.env.example` with random secure passwords, setting `MEMORY_BACKEND=postgres` and `DEV_LOGIN=true`.
2. Starts the B4 container stack: `pg-memory` (PostgreSQL 17 + pgvector), `memory-redis`, `ai-backend`, and `ai-frontend`.
3. Waits for healthchecks on both API (`:8000/health`) and chat UI (`:3000/login`).
4. Generates a dev token, initializes the schema, and seeds mock SDD specs into PostgreSQL vector store.
5. Provides clickable links: Chat UI at http://localhost:3000 (1-click "Dev Sign-in") and Swagger at http://localhost:8000/docs.

To also boot an in-container Ollama instance (profile: `ollama`):
```sh
./scripts/quickstart.sh --with-ollama
```

### Manual Docker Setup

The handover stack (issue 4.3) needs only Docker:

```sh
cp .env.example .env          # fill OPENAI_API_KEY, NEO4J_PASSWORD, SUPABASE_*; never commit .env
docker compose up -d --build  # chat UI on :3000, API on :8000 (Swagger UI at /docs); the databases stay internal
```

Services: `ai-frontend`, `ai-backend`, `vector-db` (Qdrant), `graph-db` (Neo4j), `memory-redis`, and the optional
`reranker` (`--profile cpu-reranker`). The backend starts once the databases are healthy; their data lives in named
volumes, so `docker compose down` then `up` keeps the chats, vectors and graph. For development, add
`COMPOSE_FILE=docker-compose.yml:docker-compose.dev.yml` to `.env`: the backend then runs from the mounted source
with reload, the databases are published on the host (Qdrant dashboard on :6333/dashboard, Neo4j Browser on :7474,
Redis on :6379), and the UI runs with `npm run dev` on :3001 (see `frontend/README.md`).

Create the collection once (idempotent; every API call needs a token, see below):

```sh
TOKEN=$(docker compose exec -T ai-backend python -m scripts.dev_token)
curl -X POST localhost:8000/api/v1/system/init-db -H "Authorization: Bearer $TOKEN"
```

Ingest the SDD Markdown files of `backend/mock_data` (or another directory) into Qdrant; safe to run again:

```sh
docker compose exec ai-backend python -m scripts.ingest_sdd_to_vector [SOURCE_DIR]
```

Each file needs an `id:` in its frontmatter (the file name is used otherwise). Chunks are split on `#`/`##`/`###`,
at most 800 tokens each; tables and code blocks are never cut. Running it again embeds only the chunks that changed; a
removed chunk is closed (`valid_to`), not deleted, so a search can still ask about the past.

Extract the knowledge graph (gpt-4o-mini, Structured Outputs) into Neo4j; also safe to run again:

```sh
docker compose exec ai-backend python -m scripts.setup_neo4j                  # uniqueness constraints on id
docker compose exec ai-backend python -m scripts.ingest_sdd_to_graph [PATH ...]  # files or directories; default mock_data
```

Neo4j Browser: http://localhost:7474 (user `neo4j`, password `NEO4J_PASSWORD` from `.env`); try `MATCH (n) RETURN n`.
The extraction prompt is `backend/prompts/graph_extraction.yaml`; the ontology (labels `Spec`, `Feature`,
`Database_Table`, `API_Endpoint`, `Role`; relations `DEFINES`, `CALLS`, `MODIFIES`, `DEPENDS_ON`) is enforced by
`backend/cyberos_ai/services/graph_models.py`. A chunk the model answers badly is logged as a warning and skipped.

The graph keeps its history the same way: only changed chunks go to the model, and facts of removed chunks close. A
spec whose model call still fails after the retries is not applied at all; the run goes on with the others and exits
1 naming it, so run it again. A graph ingested before this change must be dropped once
(`… -m scripts.ingest_sdd_to_graph --drop-legacy`), then ingested again.

To forget a spec, past included, delete it from both memories (each script handles its own store):

```sh
docker compose exec ai-backend python -m scripts.ingest_sdd_to_vector --delete SPC-5  # Qdrant points + whole document
docker compose exec ai-backend python -m scripts.ingest_sdd_to_graph --delete SPC-5   # every fact only SPC-5 stated
```

Search both memories (issue 1.4). Qdrant and Neo4j are queried concurrently, results are re-ranked by
`BAAI/bge-reranker-v2-m3`, scores below 0.3 dropped, the best 5 returned with their `spec_ids`. Every call needs a
Supabase access token; locally, `scripts.dev_token` mints one from the local `SUPABASE_JWT_SECRET` (as above):

```sh
curl -X POST localhost:8000/api/v1/memory/search -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"query": "API gửi mail đăng ký ảnh hưởng đến bảng nào?"}'
```

Add `"as_of": "2026-10-15T09:00:00+07:00"` to the body to search what was valid at that time; vector results then carry
the spec `revision` they were read from.

### Choosing the memory backend

`MEMORY_BACKEND` picks where the chunks, documents and graph live (PoC-A2, #297): `qdrant-neo4j` (the default, as
above) or `postgres`, one Postgres with pgvector for all three. The API, the scripts and the evaluation work the same on
either; a fact in Postgres keeps one validity interval per source, so deleting a spec leaves a shared fact valid
exactly while the other specs stated it. To try Postgres, set `PG_MEMORY_PASSWORD` (and `PG_MEMORY_USER`,
`PG_MEMORY_DB` if you like) in `.env`, start the service, then create the schema and ingest:

```sh
docker compose --profile postgres up -d pg-memory   # pgvector/pgvector:pg17; port 5433 on the host in development
# .env: MEMORY_BACKEND=postgres (POSTGRES_URL is set for the ai-backend container from PG_MEMORY_*)
docker compose up -d ai-backend
curl -X POST localhost:8000/api/v1/system/init-db -H "Authorization: Bearer $TOKEN"   # {"backend": "postgres", ...}
docker compose exec ai-backend python -m scripts.ingest_sdd_to_vector
docker compose exec ai-backend python -m scripts.ingest_sdd_to_graph
```

Outside Docker (`uv run --env-file ../.env`), `POSTGRES_URL` in `.env` points at `localhost:5433`. The tables are in the
schema `POSTGRES_SCHEMA` (default `memory`). The backend starts even when Postgres is down; searches then answer 503
`postgres unavailable` until it is up. Each backend keeps its own data: switching ingests again.

#### Hybrid Search (pgvector + FTS + RRF) & Semantic Cache

On `postgres`, the retriever runs **Hybrid Search** combining dense vector search (pgvector cosine) and sparse Full-Text Search (`websearch_to_tsquery` on a generated `tsv tsvector` column with GIN index), fused via **Reciprocal Rank Fusion (RRF)** ($k=60, w_{\text{vec}}=0.6, w_{\text{fts}}=0.4$). Exact keyword matches (spec codes, table names, Vietnamese search terms) receive top rank before re-ranking.

Additionally, **Semantic Cache** on Redis (`memory-redis:6379`) caches Turn 0 queries with sub-2ms response times (`{"type": "cached", "cached": true}`), protects multi-turn conversations against context bleed by automatically bypassing cache when history > 0, and supports $O(1)$ atomic project version bumping on approvals or ingest updates.

For end-to-end deployment steps, test commands, and live verification scripts, open the interactive HTML guide:
- Document: `ai/docs/DEPLOYMENT_AND_TESTING_GUIDE.html`
- CLI command to view: `open ai/docs/DEPLOYMENT_AND_TESTING_GUIDE.html`

The re-ranker is a separate service with the TEI `/rerank` API. On CPU it takes about 4 s per pair, so during
development on a Mac run it on the GPU (first start downloads the model, about 2.2 GB):

```sh
cd backend && uv run --group local-reranker python -m scripts.local_reranker   # port 8081
```

The CPU container stays available with `docker compose --profile cpu-reranker up -d` (port 8080 in development).
Which re-ranker production uses (a GPU server or Cohere Rerank) is open on #266. Without a reachable re-ranker the
search still answers, vector hits by score then graph facts, and logs `reranker unavailable`. Each search logs its
stage timings: `[HybridRetriever] semantic … ms, relational … ms, rerank … ms, total … ms`.

Chat with the agent (epics #267–#268): `POST /api/v1/chat` answers once done; `POST /api/v1/chat/stream` streams
the answer as Server-Sent Events, one JSON object per event: `status` (what the agent is doing, sent first),
`text_delta`, `reset` (drop the text streamed so far: it was a draft), `error` and `done`. Closing the connection
cancels the run (`Client disconnected. Cancelling LLM run...` in the log) and keeps the question with the text shown.
A greeting is answered at once, without tools. When a question's first tool is one of the SDD tools, that round also
picks the relevant specs from the catalog (one LLM call, `prompts/spec_selection.yaml`, at most 8) and reads them
whole; other tools run alone. All count against
`AGENT_MAX_TOOL_CALLS` (default 12). `LLM_MODEL_THOROUGH` (optional) then answers with another model, e.g. `qwen3:14b`
thinking (`ollama pull qwen3:14b`): slower, minutes per question, but it reasons far better.
`GET /api/v1/specs/{spec_id}` returns the card a citation badge shows (title, owner, status). The chat UI is in
`frontend/` (see its README).

```sh
curl -N -X POST localhost:8000/api/v1/chat/stream -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"session_id": "demo", "message": "Khi nhận IPN từ VNPay, hệ thống chống xử lý trùng như thế nào?"}'
```

The ai-backend container validates its settings before starting: a missing, empty or misspelled required variable
stops it with a pydantic `ValidationError` (`docker compose logs ai-backend`).

Tracing (issue 4.1): with `LANGFUSE_PUBLIC_KEY` and `LANGFUSE_SECRET_KEY` set, every chat turn is a Langfuse trace
grouped by session, with tokens, latency, tool arguments and cost; secrets are masked first, and a Langfuse that is
down never stops a chat. Evaluation (issue 4.2): `scripts/evaluate_ai.py` scores the agent on
`backend/qa_golden_dataset.csv` with Ragas (see [handover](docs/handover.md#evaluation)).

## Develop

```sh
cd backend
uv sync
uv run --env-file ../.env pytest   # the Neo4j tests skip without NEO4J_URI / NEO4J_PASSWORD
uv run ruff check . && uv run ruff format --check .
uv run --group eval --env-file ../.env python scripts/evaluate_ai.py --limit 3   # a quick evaluation (EVAL_* judge)
```
