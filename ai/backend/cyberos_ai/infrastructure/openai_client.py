"""The one place an OpenAI client is built: an OpenAI-compatible local server (Ollama, LM Studio)."""

import ipaddress
from urllib.parse import urlparse

from openai import AsyncOpenAI

from cyberos_ai.core.config import Settings
from cyberos_ai.infrastructure.tracing import TracedOpenAI, Tracing

_ALLOWED_LOCAL_HOSTS = {
    "localhost",
    "127.0.0.1",
    "::1",
    "host.docker.internal",
    "ollama",
}


def require_local_inference_url(url: str | None, setting_name: str = "OPENAI_BASE_URL") -> str:
    """Validate that the configured inference endpoint targets a local or private service (DEC-116).

    Rejects public cloud providers and untrusted external hostnames to prevent data exfiltration.
    """
    if not url:
        raise ValueError(
            f"{setting_name} must be explicitly configured to an allowed local inference endpoint (DEC-116); "
            "silent cloud provider fallback is forbidden."
        )

    try:
        parsed = urlparse(url)
    except Exception as exc:
        raise ValueError(f"{setting_name} is invalid (DEC-116): {exc}") from exc

    if parsed.scheme not in ("http", "https"):
        raise ValueError(f"{setting_name} scheme must be http or https (DEC-116); got scheme '{parsed.scheme}'.")

    hostname = parsed.hostname
    if not hostname:
        raise ValueError(f"{setting_name} must contain a valid hostname (DEC-116).")

    # 1. Explicitly whitelisted local or docker hosts
    if hostname.lower() in _ALLOWED_LOCAL_HOSTS:
        return url

    # 2. IP literal check: must be private or loopback, excluding link-local (169.254.169.254) and unspecified (0.0.0.0)
    try:
        ip = ipaddress.ip_address(hostname.strip("[]"))
        if (ip.is_private or ip.is_loopback) and not ip.is_unspecified and not ip.is_link_local:
            return url
        raise ValueError(f"{setting_name} target '{hostname}' is not an allowed local inference endpoint (DEC-116).")
    except ValueError as e:
        if "not an allowed local inference endpoint" in str(e):
            raise

    # 3. Single-label hostnames without dots (e.g. Docker container or local service name like lmstudio)
    if "." not in hostname:
        return url

    raise ValueError(f"{setting_name} target '{hostname}' is not an allowed local inference endpoint (DEC-116).")


def build_openai_client(settings: Settings, tracing: Tracing | None = None) -> AsyncOpenAI | TracedOpenAI:
    base_url = require_local_inference_url(settings.openai_base_url, "OPENAI_BASE_URL")
    # max_retries=0: services/openai_retry.py is the only retry layer
    client = AsyncOpenAI(
        api_key=settings.openai_api_key.get_secret_value(),
        base_url=base_url,
        max_retries=0,
        timeout=settings.openai_timeout_seconds,
    )
    # traced: each completion and embedding is a generation of the current trace (issue 4.1)
    return TracedOpenAI(client, tracing) if tracing is not None and tracing.enabled else client


def build_embedding_client(settings: Settings, tracing: Tracing | None = None) -> AsyncOpenAI | TracedOpenAI:
    if settings.embedding_base_url:
        base_url = require_local_inference_url(settings.embedding_base_url, "EMBEDDING_BASE_URL")
        api_key = (
            settings.embedding_api_key.get_secret_value()
            if settings.embedding_api_key
            else settings.openai_api_key.get_secret_value()
        )
        client = AsyncOpenAI(
            api_key=api_key,
            base_url=base_url,
            max_retries=0,
            timeout=settings.openai_timeout_seconds,
        )
        return TracedOpenAI(client, tracing) if tracing is not None and tracing.enabled else client
    return build_openai_client(settings, tracing)


