"""Application settings, loaded once from the environment (and `.env` when run outside Docker).

Fail-fast: a missing, empty or misspelled required variable raises a pydantic ValidationError at startup,
so the server refuses to start instead of failing on the first request (issue 1.1).
"""

from functools import lru_cache

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # hide_input_in_errors: a validation error must never print a secret it was given into the logs
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="forbid", hide_input_in_errors=True
    )

    openai_api_key: SecretStr = Field(min_length=1)
    qdrant_url: str = Field(min_length=1)
    neo4j_uri: str = Field(min_length=1)
    neo4j_password: SecretStr = Field(min_length=1)
    reranker_url: str = Field(min_length=1)
    redis_url: str = Field(min_length=1)  # chat working memory (issue 2.1)
    supabase_url: str = Field(min_length=1)  # e.g. https://<project>.supabase.co; tokens are issued by <url>/auth/v1

    # unset or empty: the OpenAI API; otherwise an OpenAI-compatible server such as Ollama or LM Studio
    openai_base_url: str | None = None
    # only for projects still signing with the legacy JWT secret (HS256); asymmetric keys come from the JWKS endpoint
    supabase_jwt_secret: SecretStr | None = None
    neo4j_user: str = "neo4j"
    llm_model: str = "gpt-4o-mini"
    # sent only when set: "none" turns thinking off on Ollama (qwen3: ~0.7 s instead of ~3 s); gpt-4o-mini refuses it
    llm_reasoning_effort: str | None = None
    # one call to the model or embedding server gives up after this (the SDK default is 10 minutes); the retry policy
    # then tries again, so a hung server cannot hold a search or an ingestion for long
    openai_timeout_seconds: float = Field(default=60, gt=0)
    embedding_model: str = "text-embedding-3-small"
    embedding_dimensions: int = 1536
    qdrant_collection: str = "sdd_specs"
    documents_collection: str = "sdd_documents"  # whole specs, vectorless (issue 2.2)
    # tool calls the agent may make per question (issue 2.3, point 7 on #266: 5); at most 50, a backstop for loops
    agent_max_tool_calls: int = Field(default=5, ge=1, le=50)

    @field_validator("openai_base_url", "supabase_jwt_secret", "llm_reasoning_effort", mode="before")
    @classmethod
    def _empty_means_unset(cls, value):
        return value or None


@lru_cache
def get_settings() -> Settings:
    return Settings()
