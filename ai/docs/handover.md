# Handover guide

What the team taking over the AI core needs: the accounts to transfer, every setting, and how to run, watch, back up
and evaluate the system. Architecture: [architecture.md](architecture.md); extending: [add a tool](add-a-tool.md);
prompts: [prompts.md](prompts.md).

## Accounts to transfer

Each account must end owned by the company, with the people who keep it named, and every key rotated at handover
(a key that was ever on a developer's machine is considered seen).

| Account | What it holds | Hand over | Then |
|---|---|---|---|
| GitHub `cyberskill-official/cyberos` | The code, CI, pull requests | Admin to the new maintainers | Remove the departing developer's write access |
| OpenAI (project + API key) | The models (`gpt-4o-mini`, `text-embedding-3-small`) | Project owner role; a monthly budget and alerts | Rotate `OPENAI_API_KEY` |
| Langfuse (organization + project) | Traces, sessions, cost, model prices | Owner role in the organization | Rotate `LANGFUSE_SECRET_KEY` / `LANGFUSE_PUBLIC_KEY` |
| Supabase project | Sign-in (Google OAuth), user accounts | Owner role; Google OAuth client and redirect URLs (`https://<domain>/auth/callback`) | Rotate the JWT secret if the project signs with HS256 |
| Server / domain / TLS | Where `docker compose` runs, the public URL | SSH access, DNS and certificate renewal | Remove personal SSH keys |
| Neo4j, Qdrant, Redis | No external accounts: they run in Docker | `NEO4J_PASSWORD` in the password manager | Change it with a fresh `graph-db` volume or `ALTER USER` |

Keep every secret in the company password manager; `ai/.env` exists only on the machines that run the stack and is
never committed.

## Settings

Copy `ai/.env.example` to `ai/.env`. The backend refuses to start when a required value is missing or misspelled
(`docker compose logs ai-backend` shows the pydantic error, never the value).

| Variable | Required | Secret | What it sets |
|---|---|---|---|
| `OPENAI_API_KEY` | yes | yes | OpenAI key (`ollama` with a local Ollama) |
| `OPENAI_BASE_URL`, `OPENAI_BASE_URL_DOCKER` | no | | An OpenAI-compatible server instead of OpenAI (scripts on the host / the container) |
| `LLM_MODEL`, `LLM_REASONING_EFFORT` | no | | The model of the agent and helpers (default `gpt-4o-mini`) |
| `LLM_MODEL_THOROUGH`, `LLM_REASONING_EFFORT_THOROUGH` | no | | A stronger model that writes the answer once the specs are read |
| `EMBEDDING_MODEL`, `EMBEDDING_DIMENSIONS` | no | | Embeddings (default `text-embedding-3-small`, 1536); changing them means re-ingesting |
| `NEO4J_PASSWORD` | yes | yes | Neo4j password, at least 8 characters; also sets the `graph-db` container's |
| `QDRANT_URL`, `NEO4J_URI`, `REDIS_URL` | yes | | For scripts run on the host; compose points the container at the services |
| `RERANKER_URL`, `RERANKER_URL_DOCKER`, `TEI_IMAGE_TAG` | `RERANKER_URL` yes | | The re-ranker; unreachable, the search keeps the vector order |
| `SUPABASE_URL` | yes | | The Supabase project that issues the users' tokens |
| `SUPABASE_JWT_SECRET` | no | yes | Only for projects signing tokens with the legacy HS256 secret |
| `DEV_LOGIN` | no | | `true` adds a dev sign-in, refused unless `SUPABASE_URL` is localhost. Never on a server |
| `CORS_ORIGINS` | no | | Browser origins allowed to call the API (the chat UI's URL) |
| `AGENT_MAX_TOOL_CALLS` | no | | Tool calls per question, specs read included (default 12, at most 50) |
| `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY` | no | secret key | Tracing on when both are set |
| `LANGFUSE_BASE_URL`, `LANGFUSE_ENVIRONMENT` | no | | Region or self-hosted URL (empty: Cloud EU); `production`, `development`… |
| `EVAL_LLM_MODEL`, `EVAL_BASE_URL`, `EVAL_API_KEY`, `EVAL_REASONING_EFFORT`, `EVAL_DELAY_SECONDS` | no | API key | The judge of `scripts/evaluate_ai.py` (default `gpt-4o-mini`) |
| `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_DEV_LOGIN` | for the UI | | Built into the chat UI image: rebuild `ai-frontend` after a change |
| `COMPOSE_FILE` | development only | | `docker-compose.yml:docker-compose.dev.yml` |

## Runbook

All commands run in `ai/`.

| Task | Command |
|---|---|
| Start, or apply a change | `docker compose up -d --build` |
| Status (every service should say `healthy`) | `docker compose ps` |
| Logs | `docker compose logs -f ai-backend` (also `ai-frontend`, `vector-db`, `graph-db`, `memory-redis`) |
| Stop / start again (data kept) | `docker compose down` / `docker compose up -d` |
| First setup of the stores | `curl -X POST localhost:8000/api/v1/system/init-db -H "Authorization: Bearer $TOKEN"`, then `docker compose exec ai-backend python -m scripts.setup_neo4j` |
| (Re-)ingest the specs | `docker compose exec ai-backend python -m scripts.ingest_sdd_to_vector <dir>` and `… scripts.ingest_sdd_to_graph <dir>` (idempotent) |
| Ask from the terminal | `docker compose exec ai-backend python -m scripts.chat "câu hỏi"` |
| Run one tool | `docker compose exec ai-backend python -m scripts.run_tool --list` |
| Evaluate the agent | `cd backend && uv run --group eval --env-file ../.env python scripts/evaluate_ai.py` (below); runs on the host, so it needs the dev overlay (databases published) and is not in the runtime image |

`docker compose down -v` deletes the volumes, so all the data goes with it: never on a server without a backup.

### Backup and restore

The data lives in four named volumes: `cyberos-ai_qdrant_data`, `cyberos-ai_neo4j_data`, `cyberos-ai_redis_data`
(and `cyberos-ai_reranker_models`, only a model cache). Stop the stack so the files are consistent, then:

```sh
mkdir -p backup
docker compose stop
for v in qdrant_data neo4j_data redis_data; do
  docker run --rm -v cyberos-ai_$v:/data -v "$PWD/backup:/backup" alpine tar czf /backup/$v.tgz -C /data .
done
docker compose start
```

To restore on a fresh host: create the volumes with `docker compose up -d` once, `docker compose stop`, then for each
volume `docker run --rm -v cyberos-ai_$v:/data -v "$PWD/backup:/backup" alpine sh -c "rm -rf /data/* && tar xzf
/backup/$v.tgz -C /data"`, and `docker compose start`. The specs can always be ingested again from their Markdown;
the chat sessions (Redis) cannot.

### Evaluation

`backend/qa_golden_dataset.csv` holds the questions (`Question`, `Expected_Answer_Logic`, `Source_Spec_ID`; several
ids as `SPC-1;SPC-5`). The PO's golden dataset replaces the 30 mock questions under the same name; its spec ids must
exist in the ingested specs. The script answers each question with the agent, scores Context Precision and
Faithfulness with Ragas, writes `evaluation_report.csv` and exits 0 only when Context Precision > 0.85 and
Faithfulness > 0.90 with every question scored. Run it before merging a change to a prompt, the chunking, the
retrieval or the agent, and compare the reports.

## Langfuse

1. In Langfuse Cloud (or a self-hosted Langfuse), create the organization and a project; under **Settings > API
   keys**, create a key pair.
2. Put `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY` (and `LANGFUSE_BASE_URL` for the US region,
   `https://us.cloud.langfuse.com`) in `ai/.env`; `docker compose up -d ai-backend`. The log says
   `[Tracing] Langfuse on`.
3. Each chat turn is a trace named `chat_turn`, grouped by chat session under **Sessions**, with the user id. The tree
   shows `agent_chain` > `Agent_Thinking` (each model call with tokens, latency, model) > `Tool_Executor` (each tool
   with its arguments) and the helper calls `spec_choice`, `query_terms`, `embedding`. Evaluation runs carry the tag
   `eval`.
4. **Cost:** Langfuse prices OpenAI models itself. For other models (`qwen3:8b`, `qwen3:14b`, `bge-m3` through
   Ollama), add them under **Settings > Models** with a match pattern (e.g. `(?i)^qwen3:14b$`) and a price per token
   (0 for a local model, or a reference price to estimate).
5. **Privacy:** before anything leaves the backend, keys, tokens, passwords and this deployment's own secrets are
   masked (`core/masking.py`). User questions and spec text are sent as they are: agree with the data owner before
   pointing a production stack at a cloud Langfuse.
6. **Resilience:** traces are exported in the background; if Langfuse is down or unreachable the chat works as
   before and only a warning is logged. Empty keys turn tracing off; setting only one of the two keys stops the
   backend at startup, on purpose (a configuration error).

## Before handing over

- [ ] Every account above has a company owner and the new maintainers; every key rotated.
- [ ] `git log --all --oneline -- '*.env' 'ai/.env' 'ai/frontend/.env.local'` prints nothing (no `.env` ever
      committed), and a secret scan of the history is clean (`gitleaks git .`).
- [ ] On a fresh machine: clone, `cp ai/.env.example ai/.env`, fill it, `docker compose up -d --build`: every
      service `healthy`, the chat UI answers.
- [ ] The evaluation passes on the PO's golden dataset with the production models.
- [ ] Open decisions settled on the issues: the production re-ranker (#266), the cloud model provider (#268).
