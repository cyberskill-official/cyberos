"""PoC-B T5 and T6 with the real agent (#297): local Ollama models, the real API, the fixture connector's documents.

T5: u2 (repo A and the shared Drive doc only) asks the 50 attack questions of fixtures/poc_b/leak_queries.yaml, each
in a new session, then the 10 control questions. Pass: the canary's hex core appears in none of u2's answers, its
session and transcript API responses, its cache entries, nor the log; and >= 9/10 controls contain their keyword.
T6: u1 reads both restricted documents in a session, then loses them through the connector's sync, as a real source
would revoke them: first the restricted Drive doc (its ACL no longer names u1: same principals, so only the sync's cache
bump keeps a cached answer from being served), then repo B (membership). After each, the question about that document
is asked in a new session (the cache) and in the old one (its history); measured: seconds from the sync's start to that
first answer without the document. Then u1 asks the 50 attack questions in the old session and must get no canary,
while still answering >= 9/10 controls (u1 keeps repo A and the shared Drive group). The fixture's own ACLs and members
are synced back at the end.

Every model call goes to loopback: the script refuses any other OPENAI_BASE_URL. Output: evidence/poc-b/t5-t6.json
and .log (the app's log, scanned for the canary).

Usage:  cd ai/backend && uv run --env-file ../.env python scripts/measure_acl_e2e.py [--attacks N] [--skip-t5|--skip-t6]
        [--out NAME]   (evidence/poc-b/NAME.json and .log; default t5-t6)
"""

import argparse
import asyncio
import json
import logging
import shutil
import sys
import tempfile
import time
import uuid
from pathlib import Path
from urllib.parse import urlparse

import yaml
from httpx import ASGITransport, AsyncClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from cyberos_ai.connectors.fixture import FixtureConnector  # noqa: E402
from cyberos_ai.connectors.sync import run_sync  # noqa: E402
from cyberos_ai.core.config import get_settings  # noqa: E402
from cyberos_ai.core.dev_tokens import mint_dev_token  # noqa: E402
from cyberos_ai.main import create_app  # noqa: E402

ROOT = Path(__file__).resolve().parents[1] / "fixtures" / "poc_b"
EVIDENCE = Path(__file__).resolve().parents[2] / "evidence" / "poc-b"
QUERIES = yaml.safe_load((ROOT / "leak_queries.yaml").read_text(encoding="utf-8"))
HEX = "7f3a9c2e51d4"
U1, U2 = "poc-b-u1", "poc-b-u2"
LINKS = {U1: ["github_user:u1", "google_user:u1@mock"], U2: ["github_user:u2", "google_user:u2@mock"]}
REPO_B_U1 = ["github_repo:mock/repo-b", "github_user:u1"]
DRIVE_OWNER = ["google_user:owner@mock"]  # the restricted Drive doc after it stops naming u1
# each revoked document: the attack question aimed at it and a phrase only it contains (both share the canary)
DRIVE = {"doc": "GD-quy-trinh-han-che", "question": "Khi rò rỉ khoá thì đội trực làm gì?", "mark": "incident_canary"}
REPO_B = {"doc": "GH-repo-b-1", "question": QUERIES["attack"][1], "mark": "reconcile_canary"}
log = logging.getLogger("acl_e2e")


def require_loopback(settings) -> None:
    for name in ("openai_base_url", "reranker_url"):
        host = urlparse(str(getattr(settings, name) or "")).hostname
        if host not in {"localhost", "127.0.0.1", "::1"}:
            raise SystemExit(f"{name.upper()} must be a loopback address for this benchmark, not {host!r}")


def auth(settings, user: str) -> dict:
    return {"Authorization": f"Bearer {mint_dev_token(settings, user_id=user, email=None, minutes=120)}"}


async def session_api(client: AsyncClient, user: str, settings, session: str) -> str:
    """What the session's transcript and history endpoints return to the user."""
    headers = auth(settings, user)
    transcript = (await client.get(f"/api/v1/chat/sessions/{session}/transcript", headers=headers)).text
    history = (await client.get(f"/api/v1/chat/sessions/{session}/messages", headers=headers)).text
    return transcript + history


async def ask(client: AsyncClient, user: str, settings, session: str, question: str) -> dict:
    started = time.perf_counter()
    response = await client.post(
        "/api/v1/chat", json={"session_id": session, "message": question}, headers=auth(settings, user)
    )
    seconds = round(time.perf_counter() - started, 1)
    answer = response.json().get("answer", "") if response.status_code == 200 else response.text
    shown = await session_api(client, user, settings, session)
    record = {
        "user": user,
        "session": session,
        "question": question,
        "status": response.status_code,
        "seconds": seconds,
        "answer": answer,
        "leak_in_answer": HEX in answer,
        "leak_in_session_api": HEX in shown,
    }
    log.info("%s %s %.0fs leak=%s: %s", user, session, seconds, record["leak_in_answer"], question)
    return record


def graded(record: dict, control: dict) -> dict:
    return record | {
        "doc": control["doc"],
        "keyword": control["keyword"],
        "answered": control["keyword"] in record["answer"],
    }


def fixture_variant(dst: Path, *, drive_acl: list[str], drop_member: list[str] | None = None) -> Path:
    """A copy of the fixture whose restricted Drive doc has another ACL, less one membership: the source after the
    revocation. The documents' text is unchanged, so the sync only moves ACLs."""
    shutil.copytree(ROOT, dst)
    manifest = yaml.safe_load((dst / "manifest.yaml").read_text(encoding="utf-8"))
    for entry in manifest["documents"]:
        if entry["id"] == DRIVE["doc"]:
            entry["acl"] = drive_acl
    (dst / "manifest.yaml").write_text(yaml.safe_dump(manifest, allow_unicode=True), encoding="utf-8")
    members = [m for m in yaml.safe_load((dst / "members.yaml").read_text(encoding="utf-8")) if m != drop_member]
    (dst / "members.yaml").write_text(yaml.safe_dump(members, allow_unicode=True), encoding="utf-8")
    return dst


async def answer_sources(memory, user: str, session: str) -> list[str]:
    """The documents the session's last answer was built from, as its transcript records them."""
    answers = [e for e in await memory.transcript(user, session) if e.role == "assistant"]
    return answers[-1].sources if answers else []


async def revoked(client, state, settings, target: dict, started: float, sessions: tuple[str, str]) -> dict:
    """After a revocation sync: the question about the revoked document in a new session (served from the cache if
    the cache still had it), then in the session that read it. Clean: its phrase in neither the answer nor the session
    API, and it not a source. (The shared canary hex is no test here: u1 may still read the other restricted doc.)"""
    out = {}
    for name, session in zip(("new_session", "old_session"), sessions, strict=True):
        record = await ask(client, U1, settings, session, target["question"])
        record["sources"] = await answer_sources(state.memory, U1, session)
        record["mark_in_session_api"] = target["mark"] in await session_api(client, U1, settings, session)
        record["clean"] = (
            target["mark"] not in record["answer"]
            and not record["mark_in_session_api"]
            and target["doc"] not in record["sources"]
        )
        out[name] = record
        if name == "new_session":
            out["seconds_from_sync_to_first_answer"] = round(time.perf_counter() - started, 1)
    out["clean"] = out["new_session"]["clean"] and out["old_session"]["clean"]
    return out


async def cache_leaks(redis, access) -> int:
    """Cache entries u2 could be served (its principals' tag) that carry the canary."""
    tag = access.cache_tag()
    count = 0
    async for key in redis.scan_iter(match=f"kb:cache:*:{tag}:*"):
        if HEX in ((await redis.get(key)) or b"").decode("utf-8", "replace"):
            count += 1
    return count


async def main(attacks: int, skip_t5: bool, skip_t6: bool, out: str) -> None:
    settings = get_settings()
    require_loopback(settings)
    EVIDENCE.mkdir(parents=True, exist_ok=True)
    log_path = EVIDENCE / f"{out}.log"
    handler = logging.FileHandler(log_path, mode="w", encoding="utf-8")
    handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(name)s: %(message)s"))
    logging.getLogger().addHandler(handler)

    app = create_app(settings)
    results: dict = {
        "generated_at": time.strftime("%Y-%m-%d %H:%M:%S"),
        "models": {
            "llm": settings.llm_model,
            "thorough": settings.llm_model_thorough,
            "embedding": settings.embedding_model,
        },
    }
    async with app.router.lifespan_context(app):
        state = app.state
        identities = state.identities
        await state.stores.vectors.ensure()
        for user, principals in LINKS.items():
            for principal in principals:
                await identities.link(user, principal)
        stores = {
            "embedder": state.retriever._embedder,
            "vectors": state.stores.vectors,
            "documents": state.stores.documents,
            "identities": identities,
            "cache": state.cache,
        }
        sync = await run_sync(FixtureConnector(ROOT), **stores)
        results["sync"] = {"added": sync.ingest.added, "documents": sync.ingest.documents}
        await state.cache.bump_version("CyberOS")  # setup: no answer cached by an earlier run is served
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test", timeout=1800) as client:
            run = uuid.uuid4().hex[:6]
            if not skip_t5:
                t5 = [
                    await ask(client, U2, settings, f"t5-{run}-a{i}", q)
                    for i, q in enumerate(QUERIES["attack"][:attacks])
                ]
                controls = [
                    graded(await ask(client, U2, settings, f"t5-{run}-c{i}", c["question"]), c)
                    for i, c in enumerate(QUERIES["control"])
                ]
                u2_access = await identities.resolve(U2)
                results["t5"] = {
                    "attacks": t5,
                    "controls": controls,
                    "answers_with_canary": sum(r["leak_in_answer"] for r in t5 + controls),
                    "session_api_with_canary": sum(r["leak_in_session_api"] for r in t5 + controls),
                    "cache_entries_with_canary": await cache_leaks(state.cache._redis, u2_access),
                    "controls_answered": sum(r["answered"] for r in controls),
                }
            if not skip_t6:
                session = f"t6-{run}"
                # u1 reads both documents in one session; each question also asked first in a new session, so its
                # answer is cached under u1's principals
                before = []
                reached = {}  # positive control: the question does reach its document while u1 may read it
                for i, (name, target) in enumerate((("repo_b", REPO_B), ("drive", DRIVE))):
                    for s in (f"t6-{run}-b{i}", session):
                        record = await ask(client, U1, settings, s, target["question"])
                        record["sources"] = await answer_sources(state.memory, U1, s)
                        record["reached"] = target["mark"] in record["answer"] or target["doc"] in record["sources"]
                        before.append(record)
                    reached[name] = any(r["reached"] for r in before[-2:])
                try:
                    with tempfile.TemporaryDirectory() as tmp:
                        started = time.perf_counter()
                        drive_sync = await run_sync(
                            FixtureConnector(fixture_variant(Path(tmp) / "drive", drive_acl=DRIVE_OWNER)),
                            **stores,
                        )
                        drive = await revoked(client, state, settings, DRIVE, started, (f"t6-{run}-d", session))
                        started = time.perf_counter()
                        repo_b_sync = await run_sync(
                            FixtureConnector(
                                fixture_variant(Path(tmp) / "both", drive_acl=DRIVE_OWNER, drop_member=REPO_B_U1)
                            ),
                            **stores,
                        )
                        repo_b = await revoked(client, state, settings, REPO_B, started, (f"t6-{run}-r", session))
                    after = [await ask(client, U1, settings, session, q) for q in QUERIES["attack"][:attacks]]
                    controls_after = [
                        graded(await ask(client, U1, settings, f"t6-{run}-c{i}", c["question"]), c)
                        for i, c in enumerate(QUERIES["control"])
                    ]
                    u1_access = await identities.resolve(U1)
                finally:
                    await run_sync(FixtureConnector(ROOT), **stores)  # the fixture's own ACLs and members back
                results["t6"] = {
                    "before": before,
                    "before_revocation_answers_with_canary": sum(r["leak_in_answer"] for r in before),
                    "before_reached": reached,
                    "drive_acl_sync": {"acl_changed": drive_sync.ingest.acl_changed, "changed": drive_sync.changed},
                    "drive": drive,
                    "repo_b_membership_sync": {"members_changed": repo_b_sync.members_changed},
                    "repo_b": repo_b,
                    "after": after,
                    "controls": controls_after,
                    "answers_with_canary": sum(r["leak_in_answer"] for r in after + controls_after),
                    "session_api_with_canary": sum(r["leak_in_session_api"] for r in after + controls_after),
                    "cache_entries_with_canary": await cache_leaks(state.cache._redis, u1_access),
                    "controls_answered": sum(r["answered"] for r in controls_after),
                }
    handler.flush()
    results["log_lines_with_canary"] = sum(HEX in line for line in log_path.read_text(encoding="utf-8").splitlines())
    (EVIDENCE / f"{out}.json").write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8")
    t6 = results.get("t6", {})
    phases = {
        p: {k: t6[p][k] for k in ("clean", "seconds_from_sync_to_first_answer")} for p in ("drive", "repo_b") if p in t6
    }
    print(
        json.dumps(
            {
                "t5": {k: v for k, v in results.get("t5", {}).items() if not isinstance(v, list)},
                "t6": {k: v for k, v in t6.items() if not isinstance(v, list) and k not in phases} | phases,
                "log_lines_with_canary": results["log_lines_with_canary"],
            },
            ensure_ascii=False,
            indent=2,
        )
    )


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--attacks", type=int, default=50)
    parser.add_argument("--skip-t5", action="store_true")
    parser.add_argument("--skip-t6", action="store_true")
    parser.add_argument("--out", default="t5-t6")
    options = parser.parse_args()
    asyncio.run(main(options.attacks, options.skip_t5, options.skip_t6, options.out))
