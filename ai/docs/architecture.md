# CyberOS AI core — architecture

The AI core answers questions about the company's SDD specs in a chat. A question goes from the browser to a FastAPI
backend, where a LangGraph agent looks the answer up in two memories of the specs (a vector store and a knowledge
graph), reads the relevant specs whole, and answers with citations. Epics: memory (#266), agent (#267), chat UI
(#268), observability, evaluation and handover (#269).

## Components

```mermaid
flowchart LR
    user(["User (browser)"])
    subgraph web["network: web"]
        fe["ai-frontend<br/>Next.js chat UI, :3000"]
        be["ai-backend<br/>FastAPI, :8000"]
    end
    subgraph agent["inside ai-backend"]
        guard["Guardrail<br/>(regex, before any model)"]
        graph_node["LangGraph agent<br/>Agent_Thinking ⇄ Tool_Executor"]
        tools["Tool registry<br/>search_sdd_knowledge, get_full_spec_content,<br/>list_sdd_specs, + your tools"]
        retriever["HybridRetriever<br/>vector + graph, re-ranked"]
        checks["Answer checks<br/>citations, technical names"]
        memory["Session memory<br/>history, summaries"]
    end
    subgraph data["network: data (internal)"]
        qdrant[("vector-db<br/>Qdrant: chunks, whole specs")]
        neo4j[("graph-db<br/>Neo4j: specs, APIs, tables")]
        redis[("memory-redis<br/>Redis: sessions, 7 days")]
        reranker["reranker<br/>TEI bge-reranker-v2-m3 (optional)"]
    end
    llm["LLM + embeddings<br/>OpenAI, or Ollama locally"]
    supabase["Supabase Auth<br/>JWT"]
    langfuse["Langfuse<br/>traces, tokens, cost"]

    user --> fe
    fe -- "REST + SSE, Bearer token" --> be
    be --> guard --> graph_node
    graph_node --> tools --> retriever
    retriever --> qdrant
    retriever --> neo4j
    retriever --> reranker
    graph_node --> checks
    graph_node <--> memory --> redis
    graph_node -.-> llm
    retriever -.-> llm
    be -.-> supabase
    be -.-> langfuse
```

| Piece | Code | Role |
|---|---|---|
| Chat UI | `frontend/` | Sessions sidebar, streamed Markdown answers, citation badges, status line |
| API | `backend/cyberos_ai/api/` | `/api/v1/chat`, `/api/v1/chat/stream` (SSE), sessions, `/api/v1/memory/search`, `/api/v1/specs/{id}`, `/health` |
| Agent | `backend/cyberos_ai/services/agent.py` | The LangGraph state machine, tool limit, answer checks, streaming |
| Tools | `backend/cyberos_ai/tools/` | One module per tool, found at startup ([add a tool](add-a-tool.md)) |
| Retrieval | `backend/cyberos_ai/services/retrieval.py` | Qdrant and Neo4j in parallel, then the re-ranker; without it, vector order |
| Memory | `backend/cyberos_ai/services/session_memory.py` | Redis history under `session_{user}:{session}`, summary over 3,000 tokens |
| Prompts | `backend/prompts/*.yaml` | Every prompt text, editable without code ([prompt dictionary](prompts.md)) |
| Tracing | `backend/cyberos_ai/infrastructure/tracing.py` | Langfuse, off without keys |
| Evaluation | `backend/scripts/evaluate_ai.py` | Ragas scores on `qa_golden_dataset.csv` |

## One chat turn

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant A as ai-backend
    participant G as Guardrail
    participant M as memory-redis
    participant T as Agent_Thinking
    participant X as Tool_Executor
    participant R as Retriever and stores
    participant L as LLM
    B->>A: POST /api/v1/chat/stream {session_id, message} + Bearer token
    A-->>B: status "Đang phân tích câu hỏi..."
    A->>G: off-topic or prompt injection?
    alt refused
        A-->>B: polite refusal, done
    else allowed
        A->>M: history (summary + recent turns, at most 4,000 tokens)
        A->>T: persona + history + question
        T->>L: decide (LLM_MODEL)
        alt small talk or follow-up
            L-->>T: answer
        else a question about the specs
            L-->>T: tool call (e.g. search_sdd_knowledge)
            T->>X: run it
            X->>R: search: Qdrant + Neo4j, re-rank
            X->>R: first SDD tool round: catalog, pick the specs (one LLM call), read them whole
            X-->>B: status per tool ("Đang đọc tài liệu SPC-2...")
            X->>T: tool results
            T->>L: answer from the specs (LLM_MODEL_THOROUGH when set)
            L-->>T: answer with [Title](SPEC_ID) citations
            T->>T: citations and technical names checked against the tool results
        end
        A-->>B: text deltas, then done
        A->>M: save the turn, summarize in the background past 3,000 tokens
    end
```

Every question may call tools at most `AGENT_MAX_TOOL_CALLS` times (12 by default, the catalog and the specs read
included). An answer that cites a spec no tool returned is asked again, then replaced by "Hệ thống không có Spec…";
an answer that names an error code, HTTP status, API, table or status no spec states is rewritten once, then flagged
"⚠️ Chưa kiểm chứng".

## Ingesting the specs

```mermaid
flowchart LR
    md["SDD Markdown<br/>frontmatter id: SPC-n"]
    md --> chunk["scripts.ingest_sdd_to_vector<br/>split on #/##/###, ≤ 800 tokens,<br/>tables and code kept whole"]
    chunk --> embed["embeddings<br/>(text-embedding-3-small or bge-m3)"]
    embed --> chunks[("Qdrant sdd_specs<br/>chunks with spec_id, headings")]
    chunk --> docs[("Qdrant sdd_documents<br/>whole specs, no vectors")]
    md --> extract["scripts.ingest_sdd_to_graph<br/>LLM structured output per section"]
    extract --> kg[("Neo4j<br/>Spec, Feature, API_Endpoint,<br/>Database_Table, Role")]
```

Both scripts are idempotent: run them again after a spec changes.

## Deployment

```mermaid
flowchart TB
    browser(["Browser"])
    subgraph host["Docker host"]
        subgraph webnet["web (bridge)"]
            fe["ai-frontend :3000"]
            be["ai-backend :8000"]
        end
        subgraph datanet["data (internal: no route outside)"]
            v[("vector-db")]
            g[("graph-db")]
            r[("memory-redis")]
            rr["reranker (profile cpu-reranker)"]
        end
    end
    browser -- ":3000" --> fe
    browser -- ":8000 API, CORS" --> be
    be --- v
    be --- g
    be --- r
    be --- rr
    be -. "internet: OpenAI, Supabase, Langfuse" .-> cloud(("cloud services"))
```

`docker-compose.yml` publishes only ports 3000 and 8000. The backend sits on both networks; the databases only on
`data`, with named volumes (`qdrant_data`, `neo4j_data`, `redis_data`). `ai-backend` starts once the three databases
are healthy, `ai-frontend` once the backend is. See the [README](../README.md#run) and the [handover guide](handover.md).

## The agent graph

As `docker compose exec ai-backend python -m scripts.agent_graph` prints it (`draw_mermaid()`):

```mermaid
graph TD;
    __start__([__start__]):::first
    Agent_Thinking(Agent_Thinking)
    Tool_Executor(Tool_Executor)
    __end__([__end__]):::last
    Agent_Thinking -.-> Tool_Executor;
    Agent_Thinking -.-> __end__;
    Tool_Executor --> Agent_Thinking;
    __start__ --> Agent_Thinking;
    classDef default fill:#f2f0ff,line-height:1.2
    classDef first fill-opacity:0
    classDef last fill:#bfb6fc
```
