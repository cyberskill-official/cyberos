import pytest
from pydantic import ValidationError

from cyberos_ai.core.config import Settings


@pytest.fixture
def clean_env(monkeypatch, tmp_path):
    """Run in an empty directory with no settings in the process environment."""
    monkeypatch.chdir(tmp_path)
    for name in ("OPENAI_API_KEY", "QDRANT_URL", "EMBEDDING_MODEL", "EMBEDDING_DIMENSIONS", "QDRANT_COLLECTION"):
        monkeypatch.delenv(name, raising=False)
    return tmp_path


def test_settings_load_required_values_from_env(clean_env, monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "sk-test")
    monkeypatch.setenv("QDRANT_URL", "http://qdrant:6333")

    s = Settings()

    assert s.openai_api_key.get_secret_value() == "sk-test"
    assert s.qdrant_url == "http://qdrant:6333"
    assert s.embedding_model == "text-embedding-3-small"
    assert s.embedding_dimensions == 1536
    assert s.qdrant_collection == "sdd_specs"


def test_missing_openai_key_is_refused(clean_env, monkeypatch):
    monkeypatch.setenv("QDRANT_URL", "http://qdrant:6333")

    with pytest.raises(ValidationError, match="openai_api_key"):
        Settings()


def test_misspelled_key_in_env_file_is_refused(clean_env):
    (clean_env / ".env").write_text("OPENAI_API_KEYY=sk-test\nQDRANT_URL=http://qdrant:6333\n")

    with pytest.raises(ValidationError, match="openai_api_key"):
        Settings()


def test_empty_openai_key_is_refused(clean_env, monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "")
    monkeypatch.setenv("QDRANT_URL", "http://qdrant:6333")

    with pytest.raises(ValidationError, match="openai_api_key"):
        Settings()


def test_validation_error_does_not_print_the_api_key(clean_env, monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "sk-secret-value")

    with pytest.raises(ValidationError) as excinfo:
        Settings()

    assert "qdrant_url" in str(excinfo.value)
    assert "sk-secret-value" not in str(excinfo.value)
