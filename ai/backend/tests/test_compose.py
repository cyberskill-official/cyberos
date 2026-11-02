"""The handover stack (issue 4.3) as docker-compose.yml declares it: names, networks, healthchecks, volumes."""

import re
from pathlib import Path

import pytest
import yaml

AI = Path(__file__).resolve().parents[2]
DATABASES = ("vector-db", "graph-db", "memory-redis")


@pytest.fixture(scope="module")
def stack():
    return yaml.safe_load((AI / "docker-compose.yml").read_text(encoding="utf-8"))


def test_the_services_are_the_ones_the_issue_names(stack):
    assert {"ai-backend", "ai-frontend", *DATABASES} <= set(stack["services"])


def test_the_databases_publish_no_port_and_sit_on_an_internal_network_only(stack):
    for name in DATABASES:
        service = stack["services"][name]
        assert "ports" not in service, name
        assert service["networks"] == ["data"], name
    assert stack["networks"]["data"]["internal"] is True


def test_only_the_frontend_and_the_backend_are_reachable_from_outside(stack):
    published = {name for name, s in stack["services"].items() if s.get("ports") and not s.get("profiles")}

    assert published == {"ai-backend", "ai-frontend"}
    assert stack["services"]["ai-frontend"]["networks"] == ["web"]  # it reaches the backend's port, not the data


def test_the_backend_starts_once_the_databases_are_healthy(stack):
    depends = stack["services"]["ai-backend"]["depends_on"]

    assert {name: depends[name]["condition"] for name in DATABASES} == dict.fromkeys(DATABASES, "service_healthy")


def test_every_service_has_a_healthcheck(stack):
    unchecked = [n for n, s in stack["services"].items() if "healthcheck" not in s and not s.get("profiles")]

    assert unchecked == []


def test_the_data_lives_in_named_volumes(stack):
    mounts = {name: stack["services"][name]["volumes"][0].split(":")[0] for name in DATABASES}

    assert mounts == {"vector-db": "qdrant_data", "graph-db": "neo4j_data", "memory-redis": "redis_data"}
    assert set(mounts.values()) <= set(stack["volumes"])


def test_the_images_are_built_by_the_files_the_issue_names(stack):
    builds = {name: stack["services"][name]["build"] for name in ("ai-backend", "ai-frontend")}

    assert builds["ai-backend"]["dockerfile"] == "Dockerfile.backend" and builds["ai-backend"]["target"] == "runtime"
    assert builds["ai-frontend"]["dockerfile"] == "Dockerfile.frontend"
    assert (AI / "backend" / "Dockerfile.backend").exists() and (AI / "frontend" / "Dockerfile.frontend").exists()


def test_the_runtime_image_holds_every_tokenizer_the_code_loads():
    # the runtime user cannot write the tokenizer cache: an encoding not fetched at build time stops the app at import
    used = {
        name
        for path in (AI / "backend" / "cyberos_ai").rglob("*.py")
        for name in re.findall(r"get_encoding\(\"(\w+)\"\)", path.read_text(encoding="utf-8"))
    }
    dockerfile = (AI / "backend" / "Dockerfile.backend").read_text(encoding="utf-8")

    assert used and all(f"'{name}'" in dockerfile for name in used), used


def test_every_published_port_binds_to_loopback():
    for filename in ("docker-compose.yml", "docker-compose.dev.yml"):
        file_path = AI / filename
        assert file_path.exists(), filename
        compose = yaml.safe_load(file_path.read_text(encoding="utf-8"))
        for sname, service in compose.get("services", {}).items():
            for port in service.get("ports", []):
                msg = f"{filename} service '{sname}' port '{port}' must bind to 127.0.0.1"
                assert port.startswith("127.0.0.1:"), msg

