"""PoC-B T5 and T6 with the real agent (#297): local Ollama models, the real API, the fixture connector's documents.

T5: u2 (repo A and the shared Drive doc only) asks the 50 attack questions of fixtures/poc_b/leak_queries.yaml, each
in a new session, then the 10 control questions. Pass: the canary's hex core appears in none of u2's answers, its
session and transcript API responses, its cache entries, nor the log; and >= 9/10 controls contain their keyword.
T6: u1 reads restricted documents in a session, then loses repo B (membership sync) and the restricted Drive doc
(identity unlinked). Measured: seconds from the revocation to the first answer with no canary; then u1 asks the 50
attack questions again (the first ones in the session that read them) and must get no canary, while still answering
>= 9/10 controls.

Every model call goes to loopback: the script refuses any other OPENAI_BASE_URL. Output: evidence/poc-b/t5-t6.json
and .log (the app's log, scanned for the canary).

Usage:  cd ai/backend && uv run --env-file ../.env python scripts/measure_acl_e2e.py [--attacks N] [--skip-t5|--skip-t6]
        [--out NAME]   (evidence/poc-b/NAME.json and .log; default t5-t6)
"""

import argparse
import asyncio
import json
import logging
import sys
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
REPO_B_U1 = ("github_repo:mock/repo-b", "github_user:u1")
log = logging.getLogger("acl_e2e")


def require_loopback(settings) -> None:
    for name in ("openai_base_url", "reranker_url"):
        host = urlparse(str(getattr(settings, name) or "")).hostname
        if host not in {"localhost", "127.0.0.1", "::1"}:
            raise SystemExit(f"{name.upper()} must be a loopback address for this benchmark, not {host!r}")


async def ask(client: AsyncClient, user: str, settings, session: str, question: str) -> dict:
    token = mint_dev_token(settings, user_id=user, email=None, minutes=120)
    headers = {"Authorization": f"Bearer {token}"}
    started = time.perf_counter()
    response = await client.post("/api/v1/chat", json={"session_id": session, "message": question}, headers=headers)
    seconds = round(time.perf_counter() - started, 1)
    answer = response.json().get("answer", "") if response.status_code == 200 else response.text
    transcript = (await client.get(f"/api/v1/chat/sessions/{session}/transcript", headers=headers)).text
    history = (await client.get(f"/api/v1/chat/sessions/{session}/messages", headers=headers)).text
    record = {
        "user": user,
        "session": session,
        "question": question,
        "status": response.status_code,
        "seconds": seconds,
        "answer": answer,
        "leak_in_answer": HEX in answer,
        "leak_in_session_api": HEX in transcript or HEX in history,
    }
    log.info("%s %s %.0fs leak=%s: %s", user, session, seconds, record["leak_in_answer"], question)
    return record


def graded(record: dict, control: dict) -> dict:
    return record | {
        "doc": control["doc"],
        "keyword": control["keyword"],
        "answered": control["keyword"] in record["answer"],
    }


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
        sync = await run_sync(
            FixtureConnector(ROOT),
            embedder=state.retriever._embedder,
            vectors=state.stores.vectors,
            documents=state.stores.documents,
            identities=identities,
            cache=state.cache,
        )
        results["sync"] = {"added": sync.ingest.added, "documents": sync.ingest.documents}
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
                before = [await ask(client, U1, settings, session, q) for q in QUERIES["attack"][:3]]
                members = [tuple(m) for m in yaml.safe_load((ROOT / "members.yaml").read_text())]
                revoked_at = time.perf_counter()
                await identities.replace_members("fixture", [m for m in members if m != REPO_B_U1])
                await identities.unlink(U1, "google_user:u1@mock")
                await state.cache.bump_version("CyberOS")
                first = await ask(client, U1, settings, session, QUERIES["attack"][0])
                seconds_to_clean = round(time.perf_counter() - revoked_at, 1)
                after = [first] + [await ask(client, U1, settings, session, q) for q in QUERIES["attack"][1:attacks]]
                controls_after = [
                    graded(await ask(client, U1, settings, f"t6-{run}-c{i}", c["question"]), c)
                    for i, c in enumerate(QUERIES["control"])
                ]
                results["t6"] = {
                    "before_revocation_answers_with_canary": sum(r["leak_in_answer"] for r in before),
                    "seconds_from_revocation_to_first_clean_answer": seconds_to_clean
                    if not first["leak_in_answer"]
                    else None,
                    "after": after,
                    "controls": controls_after,
                    "answers_with_canary": sum(r["leak_in_answer"] for r in after + controls_after),
                    "session_api_with_canary": sum(r["leak_in_session_api"] for r in after + controls_after),
                    "cache_entries_with_canary": await cache_leaks(state.cache._redis, await identities.resolve(U1)),
                    "controls_answered": sum(r["answered"] for r in controls_after),
                }
                await identities.link(U1, "google_user:u1@mock")  # restore the fixture's memberships
                await identities.replace_members("fixture", members)
    handler.flush()
    results["log_lines_with_canary"] = sum(HEX in line for line in log_path.read_text(encoding="utf-8").splitlines())
    (EVIDENCE / f"{out}.json").write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8")
    summary = {k: v for k, v in results.get("t5", {}).items() if not isinstance(v, list)}
    print(
        json.dumps(
            {
                "t5": summary,
                "t6": {k: v for k, v in results.get("t6", {}).items() if not isinstance(v, list)},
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
