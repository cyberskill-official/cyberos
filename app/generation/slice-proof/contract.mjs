// Builds the generation contract inputs of the slice proof (REQ-SRC-01; migration 0009 create_generation_contract) from
// the files at the current commit: every hash computed, nothing typed by hand. The route fields stay `FILL:` until
// Stephen names and digest-pins the two local routes (DEC-213); the contract is approved and frozen only after that.
//   node generation/slice-proof/contract.mjs gen-draft-v1|gen-draft-v2 [--write]   (prints, or writes contract-<name>.json)
// prepare.mjs refuses a run when a committed contract file differs from what this builds at the checked-out commit.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..", "..", "..");
const ref = (r, extra = {}) => ({ ref: r, sha256: createHash("sha256").update(readFileSync(join(repo, r))).digest("hex"), ...extra });
const route = (id) => ({
  route: id, harness: "FILL: coding CLI name", harness_version: "FILL: exact version", harness_install: "FILL: the AGENT_INSTALL command",
  runtime: "FILL: ollama or lmstudio", model: "FILL: model name and tag", model_digest: "FILL: ollama show --modelfile digest or the model file's sha256",
  settings: { temperature: "FILL", context_tokens: "FILL", repair_rounds: "FILL: smoke-check rounds the harness allows (Aider: 3 built in)" },
});

export function contract(name) {
  if (!["gen-draft-v1", "gen-draft-v2"].includes(name)) throw new Error("name must be gen-draft-v1 or gen-draft-v2");
  const harness = ["checks.ts", "run.check.ts", "vitest.config.mts", "fixture/base.sql"].map((f) => ref(`app/generation/slice-proof/${f}`));
  const check = (c, criterion, expected) => ({ check: c, criterion, expected, harness });
  return {
    name,
    recipe_sha256: ref(`app/generation/${name}.md`).sha256,
    allowed_inputs: [
      ref("sdd/specs/sdd-first-gui/spec.md", { governs: "§3 J-02 (REQ-J02-01..05), §4 discovery group, §6 Save discovery/source draft, §13 Save conflict, §14" }),
      ref("sdd/constitution.md", { governs: "C-07, C-08" }),
      ref("sdd/plan/architecture.md", { governs: "§§1-4" }),
      ref(`app/generation/${name}.md`, { governs: "the recipe" }),
      ref("app/generation/slice-proof/fixture/base.sql", { governs: "base schema the migration runs on" }),
      ref("app/package.json", { governs: "dependency manifest" }),
      ref("app/package-lock.json", { governs: "dependency pins" }),
    ],
    dependency_pins: {
      lockfile: ref("app/package-lock.json"),
      workspace: ["Dockerfile", "compose.yaml", "observe.mjs", "smoke.mjs"].map((f) => ref(`app/generation/slice-proof/workspace/${f}`)),
      toolchain: { node: "24 (image node:24-bookworm-slim)", base_image: "FILL: node@sha256:… from docker image inspect node:24-bookworm-slim --format '{{index .RepoDigests 0}}'",
        relay_image: "FILL: alpine/socat@sha256:… from docker image inspect alpine/socat:1.8.0.3 --format '{{index .RepoDigests 0}}'" },
    },
    profile_bounds: {
      reading: "DEC-213: an eligible local profile is a local route on synthetic or public inputs (DEC-019), without a catalog entry",
      cost_cap_usd: 0, locality: "Stephen's workstation; inference served on the host, reached only through the relay",
      inputs: "public (the specification set) and synthetic", timebox_days_per_route: 2,
      routes: [route("A"), route("B")],
      fallback: "both routes fail: cloud coding agents through a revision and Gate 1 (DEC-213)",
    },
    declared_network: [
      { kind: "image-build", ref: "Debian package mirror, https://registry.npmjs.org (npm ci of the pinned lockfile), the AGENT_INSTALL source", when: "docker compose build only; never during generation" },
      { kind: "inference", ref: "http://relay:${INFERENCE_PORT} -> host.docker.internal:${INFERENCE_PORT}", when: "generation; the generator's only network" },
    ],
    deciding_checks: [
      check("ac08-race", "AC-08", "two saves on one base: first saved, second a conflict with both contents; a stale AI proposal a conflict; no row lost; replay idempotent"),
      check("ac02-denial", "AC-02", "non-member, not admitted and removed member saves refused (ERR_FORBIDDEN or ERR_NOT_FOUND), nothing written; RLS: zero rows to them and to anon, rows to a member"),
      check("schema-conformance", "REQ-J02-04", "drafts and draft_versions columns and types of the recipe; RLS on; one accepted row per version; kind accepted|conflict"),
      check("api-contract", "architecture §3", "200 saved / 409 conflict with both versions / 401 / 404 unknown draft or non-member (DEC-160) / 422 bad body"),
      check("conflict-ui", "spec §13 Save conflict", `both contents, the ${name} conflict message, keep-current and use-mine buttons, nothing resolved on render`),
    ],
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [name, flag] = process.argv.slice(2);
  const text = JSON.stringify(contract(name), null, 2) + "\n";
  if (flag === "--write") writeFileSync(join(here, `contract-${name}.json`), text); else process.stdout.write(text);
}
