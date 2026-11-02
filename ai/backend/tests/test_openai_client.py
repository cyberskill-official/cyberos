import pytest
from cyberos_ai.infrastructure.openai_client import build_openai_client
from tests.conftest import make_settings


def settings(**kw):
    return make_settings(openai_api_key="ollama", **kw)


def test_the_client_refuses_missing_base_url_to_prevent_silent_cloud_fallback():
    with pytest.raises(ValueError, match="OPENAI_BASE_URL must be explicitly configured"):
        build_openai_client(settings(openai_base_url=None))


def test_the_client_targets_a_compatible_server_when_a_base_url_is_set():
    client = build_openai_client(settings(openai_base_url="http://host.docker.internal:11434/v1"))

    assert str(client.base_url).rstrip("/") == "http://host.docker.internal:11434/v1"


def test_a_call_gives_up_after_the_configured_timeout_not_the_sdk_default_of_ten_minutes():
    assert build_openai_client(settings()).timeout == 60
    assert build_openai_client(settings(openai_timeout_seconds=15)).timeout == 15


def test_embedding_client_uses_separate_base_url_when_configured():
    from cyberos_ai.infrastructure.openai_client import build_embedding_client

    client = build_embedding_client(
        settings(
            openai_base_url="https://api.deepseek.com/v1",
            embedding_base_url="http://host.docker.internal:11434/v1",
        )
    )
    assert str(client.base_url).rstrip("/") == "http://host.docker.internal:11434/v1"

