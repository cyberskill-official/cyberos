"""Application settings, loaded once from the environment (and `.env` when run outside Docker).

Fail-fast: a missing, empty or misspelled required variable raises a pydantic ValidationError at startup,
so the server refuses to start instead of failing on the first request (issue 1.1).
"""

from functools import lru_cache

from pydantic import Field, SecretStr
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

    neo4j_user: str = "neo4j"
    llm_model: str = "gpt-4o-mini"
    embedding_model: str = "text-embedding-3-small"
    embedding_dimensions: int = 1536
    qdrant_collection: str = "sdd_specs"


@lru_cache
def get_settings() -> Settings:
    return Settings()
