"""Tests for 1-click Quickstart script and B4 Docker Compose configuration (PoC-D, DEC-116)."""

import os
import shutil
import subprocess
from pathlib import Path

import yaml

from cyberos_ai.core.config import Settings

AI_DIR = Path(__file__).resolve().parents[2]


def test_compose_supports_b4_postgres_and_ollama_profiles():
    compose_path = AI_DIR / "docker-compose.yml"
    assert compose_path.exists()
    stack = yaml.safe_load(compose_path.read_text(encoding="utf-8"))

    services = stack["services"]
    assert "ai-backend" in services
    assert "ai-frontend" in services
    assert "pg-memory" in services
    assert "ollama" in services
    assert "memory-redis" in services

    # Verify B4 pg-memory service
    assert services["pg-memory"].get("profiles") == ["postgres"]

    # Verify optional ollama container
    ollama = services["ollama"]
    assert ollama.get("profiles") == ["ollama"]
    assert "127.0.0.1:11434:11434" in ollama.get("ports", [])
    assert "ollama_data" in stack.get("volumes", {})
    assert "healthcheck" in ollama
    assert ollama["healthcheck"]["test"] == ["CMD", "ollama", "list"]

    # Verify ai-backend depends_on structure
    backend_depends = services["ai-backend"]["depends_on"]
    assert backend_depends["vector-db"]["condition"] == "service_healthy"
    assert backend_depends["vector-db"].get("required") is False
    assert backend_depends["graph-db"]["condition"] == "service_healthy"
    assert backend_depends["graph-db"].get("required") is False
    assert backend_depends["memory-redis"]["condition"] == "service_healthy"
    assert backend_depends["pg-memory"]["condition"] == "service_healthy"
    assert backend_depends["pg-memory"].get("required") is False


def test_quickstart_script_exists_and_has_valid_bash_syntax():
    script_path = AI_DIR / "scripts" / "quickstart.sh"
    assert script_path.exists(), "quickstart.sh must exist in ai/scripts"
    assert os.access(script_path, os.X_OK), "quickstart.sh must be executable"

    # Syntax check via bash -n
    proc = subprocess.run(["bash", "-n", str(script_path)], capture_output=True, text=True, check=False)
    assert proc.returncode == 0, f"Bash syntax check failed: {proc.stderr}"


def test_quickstart_env_only_generates_valid_b4_settings(tmp_path, monkeypatch):
    """Test that running quickstart.sh --env-only generates a complete, valid .env for B4 architecture."""
    # Setup isolated test directory with mock ai structure
    scripts_dir = tmp_path / "scripts"
    scripts_dir.mkdir(parents=True, exist_ok=True)

    src_script = AI_DIR / "scripts" / "quickstart.sh"
    src_example = AI_DIR / ".env.example"

    dest_script = scripts_dir / "quickstart.sh"
    dest_example = tmp_path / ".env.example"

    shutil.copy(src_script, dest_script)
    shutil.copy(src_example, dest_example)
    os.chmod(dest_script, 0o755)

    # Run quickstart.sh --env-only inside tmp_path
    proc = subprocess.run(
        ["bash", str(dest_script), "--env-only"],
        cwd=tmp_path,
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 0, f"quickstart.sh --env-only failed: {proc.stderr}\n{proc.stdout}"

    generated_env = tmp_path / ".env"
    assert generated_env.exists(), ".env was not generated"

    # Parse key-values from the generated .env
    env_vars = {}
    for line in generated_env.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        env_vars[k.strip()] = v.strip()

    assert env_vars.get("MEMORY_BACKEND") == "postgres"
    assert env_vars.get("DEV_LOGIN") == "true"
    assert env_vars.get("NEXT_PUBLIC_DEV_LOGIN") == "1"
    assert env_vars.get("POSTGRES_URL", "").startswith("postgresql://")
    assert len(env_vars.get("PG_MEMORY_PASSWORD", "")) >= 16
    assert len(env_vars.get("SUPABASE_JWT_SECRET", "")) >= 16
    assert "00000000-0000-0000-0000-000000000001" in env_vars.get("ADMIN_USER_IDS", "")

    # Set in process environment and verify Settings instantiates cleanly without ValidationError
    for k, v in env_vars.items():
        monkeypatch.setenv(k, v)

    # Required fallback values for non-postgres services in Settings
    monkeypatch.setenv("QDRANT_URL", "http://localhost:6333")
    monkeypatch.setenv("NEO4J_URI", "bolt://localhost:7687")
    monkeypatch.setenv("RERANKER_URL", "http://localhost:8081")
    monkeypatch.setenv("REDIS_URL", "redis://localhost:6379/0")

    settings = Settings(_env_file=None)
    assert settings.memory_backend == "postgres"
    assert settings.dev_login is True
    assert settings.postgres_url is not None
    assert settings.postgres_url.get_secret_value().startswith("postgresql://")
    assert settings.supabase_jwt_secret is not None
    assert "00000000-0000-0000-0000-000000000001" in settings.admin_user_id_set


def test_readme_documents_quickstart():
    readme_path = AI_DIR / "README.md"
    readme_text = readme_path.read_text(encoding="utf-8")

    assert "scripts/quickstart.sh" in readme_text
    assert "Quickstart" in readme_text
    assert "PostgreSQL + pgvector + Redis" in readme_text
