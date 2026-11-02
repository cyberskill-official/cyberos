import pytest

from cyberos_ai.infrastructure.openai_client import (
    build_embedding_client,
    build_openai_client,
    require_local_inference_url,
)
from tests.conftest import make_settings


def settings(**kw):
    return make_settings(openai_api_key="ollama", **kw)


def test_the_client_refuses_missing_base_url_to_prevent_silent_cloud_fallback():
    with pytest.raises(ValueError, match="OPENAI_BASE_URL must be explicitly configured"):
        build_openai_client(settings(openai_base_url=None))


@pytest.mark.parametrize(
    "url",
    [
        "http://localhost:11434/v1",
        "http://127.0.0.1:11434/v1",
        "http://[::1]:11434/v1",
        "http://host.docker.internal:11434/v1",
        "http://ollama:11434/v1",
        "http://lmstudio:1234/v1",
        "http://10.0.0.5:11434/v1",
        "http://192.168.1.50:11434/v1",
    ],
)
def test_local_inference_urls_are_accepted(url):
    assert require_local_inference_url(url) == url
    client = build_openai_client(settings(openai_base_url=url))
    assert str(client.base_url).rstrip("/") == url


@pytest.mark.parametrize(
    "url,target_name",
    [
        ("https://api.openai.com/v1", "api.openai.com"),
        ("https://api.deepseek.com/v1", "api.deepseek.com"),
        ("http://localhost.evil.com/v1", "localhost.evil.com"),
        ("http://localhost@api.openai.com/v1", "api.openai.com"),
        ("http://8.8.8.8/v1", "8.8.8.8"),
        ("http://169.254.169.254/v1", "169.254.169.254"),
        ("http://0.0.0.0:11434/v1", "0.0.0.0"),
    ],
)
def test_non_local_or_cloud_endpoints_are_rejected(url, target_name):
    expected = f"target '{target_name}' is not an allowed local inference endpoint \\(DEC-116\\)"
    with pytest.raises(ValueError, match=expected):
        build_openai_client(settings(openai_base_url=url))



def test_non_http_schemes_are_rejected():
    with pytest.raises(ValueError, match=r"scheme must be http or https \(DEC-116\); got scheme 'ftp'"):
        build_openai_client(settings(openai_base_url="ftp://localhost/v1"))


def test_clients_have_zero_max_retries():
    # services/openai_retry.py is the only retry layer
    chat_client = build_openai_client(settings())
    assert chat_client.max_retries == 0

    embed_client = build_embedding_client(settings())
    assert embed_client.max_retries == 0


def test_a_call_gives_up_after_the_configured_timeout_not_the_sdk_default_of_ten_minutes():
    assert build_openai_client(settings()).timeout == 60
    assert build_openai_client(settings(openai_timeout_seconds=15)).timeout == 15


def test_embedding_client_uses_separate_base_url_when_configured():
    client = build_embedding_client(
        settings(
            openai_base_url="http://localhost:11434/v1",
            embedding_base_url="http://host.docker.internal:11434/v1",
        )
    )
    assert str(client.base_url).rstrip("/") == "http://host.docker.internal:11434/v1"
    assert client.max_retries == 0


def test_embedding_client_rejects_cloud_url_even_if_openai_base_url_is_local():
    with pytest.raises(
        ValueError,
        match=r"EMBEDDING_BASE_URL target 'api.deepseek.com' is not an allowed local inference endpoint \(DEC-116\)",
    ):
        build_embedding_client(
            settings(
                openai_base_url="http://localhost:11434/v1",
                embedding_base_url="https://api.deepseek.com/v1",
            )
        )


