import pytest
from pydantic import ValidationError

from cyberos_ai.core.config import Settings


@pytest.fixture
def clean_env(monkeypatch, tmp_path):
    """Run in an empty directory with no settings in the process environment."""
    monkeypatch.chdir(tmp_path)
    for name in (
        "OPENAI_API_KEY",
        "QDRANT_URL",
        "NEO4J_URI",
        "NEO4J_USER",
        "NEO4J_PASSWORD",
        "EMBEDDING_MODEL",
        "EMBEDDING_DIMENSIONS",
        "QDRANT_COLLECTION",
        "LLM_MODEL",
    ):
        monkeypatch.delenv(name, raising=False)
    return tmp_path


def required_env(monkeypatch, **overrides):
    values = {
        "OPENAI_API_KEY": "sk-test",
        "QDRANT_URL": "http://qdrant:6333",
        "NEO4J_URI": "bolt://neo4j:7687",
        "NEO4J_PASSWORD": "graph-pass",
        "RERANKER_URL": "http://reranker:80",
        "SUPABASE_URL": "https://project.supabase.co",
    } | overrides
    for name, value in values.items():
        if value is not None:
            monkeypatch.setenv(name, value)


def test_settings_load_required_values_from_env(clean_env, monkeypatch):
    required_env(monkeypatch)

    s = Settings()

    assert s.openai_api_key.get_secret_value() == "sk-test"
    assert s.qdrant_url == "http://qdrant:6333"
    assert s.embedding_model == "text-embedding-3-small"
    assert s.embedding_dimensions == 1536
    assert s.qdrant_collection == "sdd_specs"
    assert s.neo4j_uri == "bolt://neo4j:7687"
    assert s.neo4j_user == "neo4j"
    assert s.neo4j_password.get_secret_value() == "graph-pass"
    assert s.llm_model == "gpt-4o-mini"
    assert s.reranker_url == "http://reranker:80"
    assert s.openai_base_url is None  # the OpenAI API itself
    assert s.supabase_url == "https://project.supabase.co"
    assert s.supabase_jwt_secret is None  # projects on asymmetric signing keys need no secret
    assert s.llm_reasoning_effort is None  # not sent: gpt-4o-mini refuses it


def test_missing_supabase_url_is_refused(clean_env, monkeypatch):
    required_env(monkeypatch, SUPABASE_URL=None)

    with pytest.raises(ValidationError, match="supabase_url"):
        Settings()


@pytest.mark.parametrize(
    ("value", "expected"),
    [("http://host.docker.internal:11434/v1", "http://host.docker.internal:11434/v1"), ("", None)],
)
def test_openai_base_url_points_at_a_compatible_server_or_is_empty(clean_env, monkeypatch, value, expected):
    required_env(monkeypatch, OPENAI_BASE_URL=value)

    assert Settings().openai_base_url == expected


def test_missing_neo4j_password_is_refused(clean_env, monkeypatch):
    required_env(monkeypatch, NEO4J_PASSWORD=None)

    with pytest.raises(ValidationError, match="neo4j_password"):
        Settings()


def test_missing_openai_key_is_refused(clean_env, monkeypatch):
    required_env(monkeypatch, OPENAI_API_KEY=None)

    with pytest.raises(ValidationError, match="openai_api_key"):
        Settings()


def test_misspelled_key_in_env_file_is_refused(clean_env):
    (clean_env / ".env").write_text(
        "OPENAI_API_KEYY=sk-test\nQDRANT_URL=http://qdrant:6333\nNEO4J_URI=bolt://neo4j:7687\nNEO4J_PASSWORD=p\n"
        "RERANKER_URL=http://reranker:80\nSUPABASE_URL=https://p.supabase.co\n"
    )

    with pytest.raises(ValidationError, match="openai_api_key"):
        Settings()


def test_empty_openai_key_is_refused(clean_env, monkeypatch):
    required_env(monkeypatch, OPENAI_API_KEY="")

    with pytest.raises(ValidationError, match="openai_api_key"):
        Settings()


def test_validation_error_does_not_print_the_api_key(clean_env, monkeypatch):
    required_env(monkeypatch, OPENAI_API_KEY="sk-secret-value", QDRANT_URL=None)

    with pytest.raises(ValidationError) as excinfo:
        Settings()

    assert "qdrant_url" in str(excinfo.value)
    assert "sk-secret-value" not in str(excinfo.value)
