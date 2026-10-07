from cyberos_ai.core.config import Settings
from cyberos_ai.infrastructure.openai_client import build_openai_client


def settings(**kw) -> Settings:
    base = dict(
        openai_api_key="ollama",
        qdrant_url="http://q",
        neo4j_uri="bolt://n",
        neo4j_password="p",
        reranker_url="http://r",
    )
    return Settings(_env_file=None, **(base | kw))


def test_the_client_targets_openai_by_default_and_never_retries_on_its_own():
    client = build_openai_client(settings())

    assert str(client.base_url).startswith("https://api.openai.com")
    assert client.max_retries == 0  # openai_retry is the only retry layer


def test_the_client_targets_a_compatible_server_when_a_base_url_is_set():
    client = build_openai_client(settings(openai_base_url="http://host.docker.internal:11434/v1"))

    assert str(client.base_url).rstrip("/") == "http://host.docker.internal:11434/v1"
