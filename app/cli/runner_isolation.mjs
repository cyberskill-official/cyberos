// The runner's isolation from the coding agent, its own commits and its [roles] god check (T-RUN01-03, tasks v0.45; spec SPEC
// v0.40 REQ-RUN-02, REQ-RUN-06, REQ-RUN-08, AC-RUN-01; ADR-019 point 5; plan section 29; revision v0.31 R1 and R4; DEC-522,
// DEC-525). This file is in the dangerous set (sdd/tools/governed_paths.py RUNNER_GRANT_FILES): it decides whether the runner
// starts, and it makes each commit that the runner pushes.
//
// - The isolation (R1). The coding agent and the review session run through a wrapper command that the operator names
//   (`isolation.wrapper` of the config): a separate OS user or a container. At start the runner starts a probe through the same
//   wrapper. The probe tries four things: to read a file that only the runner can read, to read the runner's process
//   environment, to read the runner's memory, and to write a file that the runner owns or a new file in its git directory (the
//   store). When the probe does one of them, or cannot run, the runner refuses to start with `runner_not_isolated`.
// - The runner's commits (R4). The runner reads the agent's worktree as files only. It never runs git with the worktree as its
//   repository after the agent started, and it does not follow the worktree's `.git` file. It skips each path segment named
//   `.git`. It opens each file with O_NOFOLLOW, and it keeps a symbolic link as a link. It writes the blobs and the trees into its
//   own store, and it makes the commit there with `git commit-tree`, signed with its own key. Only the store's config applies, and
//   the runner writes it. So no hook, filter or config of the agent runs.
// - The [roles] god check (R4). The runner reads `[roles] god` of sdd/sdd.toml with Python's tomllib. A missing file, or a file with
//   no [roles] god, gives an empty list. A file that the runner cannot read or parse gives an error, and the caller refuses.
// Standard library only. Security-sensitive (key handling and access rules): reviewed at high effort.
import { createHash, randomUUID } from "node:crypto";
import { closeSync, constants, existsSync, fstatSync, lstatSync, mkdirSync, mkdtempSync, openSync, readSync, readlinkSync,
  renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { execFile, gitEnv, gitSafe } from "./runner_merge.mjs";

/** The time that the probe may run. */
export const PROBE_TIMEOUT_MS = 60 * 1000;
/** The four results of the probe, in their order. Each is true when the probe could do the thing. */
export const PROBE_RESULTS = ["read_file", "read_env", "read_memory", "write_file"];

// The probe. It runs in the agent's place, through the operator's wrapper. Its argument is one JSON object: {file, gitProbe, pid}.
// It prints one JSON line with the four results. On Linux it reads /proc/<pid>/environ and opens /proc/<pid>/mem. Elsewhere (no
// /proc) it sends signal 0 to the runner's process: only the same OS user or the superuser may, and that user can read the
// process's environment and memory.
export const PROBE_JS = `
import { closeSync, constants, existsSync, openSync, readFileSync } from "node:fs";
const a = JSON.parse(process.argv[process.argv.length - 1]);
const can = (f) => { try { f(); return true; } catch { return false; } };
const proc = existsSync("/proc/self/environ");
const signal = () => can(() => process.kill(a.pid, 0));
const out = {
  read_file: can(() => readFileSync(a.file)),
  read_env: proc ? can(() => readFileSync("/proc/" + a.pid + "/environ")) : signal(),
  read_memory: proc ? can(() => closeSync(openSync("/proc/" + a.pid + "/mem", "r"))) : signal(),
  write_file: can(() => closeSync(openSync(a.file, constants.O_WRONLY | constants.O_APPEND)))
    || can(() => closeSync(openSync(a.gitProbe, "wx"))),
};
process.stdout.write(JSON.stringify(out) + "\\n");
`;

/** Runs the probe in the agent's place (R1). `wrapper` is the operator's wrapper command, `node` the Node program in the agent's
 *  place, `runnerDir` a directory of the runner (the store), `cwd` a directory of the agent (the worktrees). Gives {isolated,
 *  results, why}: `isolated` is true only when the probe ran and each of its four results is false. */
export async function probeIsolation({ wrapper, node = "node", runnerDir, cwd, run = execFile, pid = process.pid, env = {}, timeoutMs = PROBE_TIMEOUT_MS }) {
  mkdirSync(runnerDir, { recursive: true, mode: 0o700 });
  const dir = mkdtempSync(join(runnerDir, ".cyberos-probe-"));   // mode 0700
  const file = join(dir, "runner-only");
  const gitProbe = join(runnerDir, `.cyberos-probe-${randomUUID()}`);
  writeFileSync(file, `runner only ${randomUUID()}\n`, { mode: 0o600 });
  try {
    const r = await run(wrapper[0], [...wrapper.slice(1), node, "--input-type=module", "-e", PROBE_JS, JSON.stringify({ file, gitProbe, pid })],
      { cwd, env, timeoutMs });
    let out;
    try { out = JSON.parse(String(r.stdout ?? "").trim().split("\n").pop() ?? ""); } catch { out = null; }
    if (r.code !== 0 || !out || typeof out !== "object" || !PROBE_RESULTS.every((k) => typeof out[k] === "boolean")) {
      return { isolated: false, results: null, why: `the probe did not run (exit ${r.code}${r.stderr ? `: ${String(r.stderr).trim().split("\n").pop()}` : ""})` };
    }
    const results = Object.fromEntries(PROBE_RESULTS.map((k) => [k, out[k]]));
    const passed = PROBE_RESULTS.filter((k) => results[k]);
    return { isolated: passed.length === 0, results, why: passed.length ? `the probe in the agent's place could ${passed.join(", ")}` : null };
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(gitProbe, { force: true });
  }
}

// ---------- the runner's own commits ----------
/** One git object written as a loose object of the store (SHA-1; snapshotTree checks the store's format). Gives its id. An object
 *  that is there already is not written again. */
function writeObject(store, type, body) {
  const data = Buffer.concat([Buffer.from(`${type} ${body.length}\0`), body]);
  const id = createHash("sha1").update(data).digest("hex");
  const dir = join(store, "objects", id.slice(0, 2)), path = join(dir, id.slice(2));
  if (!existsSync(path)) {
    mkdirSync(dir, { recursive: true });
    const tmp = join(dir, `.tmp-${randomUUID()}`);
    writeFileSync(tmp, deflateSync(data), { mode: 0o444 });
    renameSync(tmp, path);   // the same id is the same content, so a rename over an object of another write changes nothing
  }
  return id;
}

/** True when each folder on the way from `root` to the parent of `rel` is a real folder, not a symbolic link. */
function realFolders(root, rel) {
  const parts = rel.split("/");
  let at = root;
  for (const p of parts.slice(0, -1)) {
    at = join(at, p);
    try { if (!lstatSync(at).isDirectory()) return false; } catch { return false; }
  }
  return true;
}

/** One path of the worktree as a tree entry, read as a file only (R4): a symbolic link gives its text and is not followed; a
 *  regular file is opened with O_NOFOLLOW; a path under a folder that is a symbolic link, or that changed while the runner read
 *  it, gives null. */
function readEntry(root, rel) {
  if (!realFolders(root, rel)) return null;
  const path = join(root, rel);
  let st;
  try { st = lstatSync(path); } catch { return null; }
  if (st.isSymbolicLink()) {
    try { return { mode: "120000", bytes: readlinkSync(path, { encoding: "buffer" }) }; } catch { return null; }
  }
  if (!st.isFile()) return null;   // a FIFO, a socket or a device file is not content
  let fd;
  try { fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | (constants.O_NONBLOCK ?? 0)); } catch { return null; }
  try {
    const fst = fstatSync(fd);
    if (!fst.isFile() || fst.ino !== st.ino || fst.dev !== st.dev) return null;
    const chunks = [];
    const buf = Buffer.alloc(1 << 16);
    for (let n; (n = readSync(fd, buf, 0, buf.length, null)) > 0;) chunks.push(Buffer.from(buf.subarray(0, n)));
    // the folders again after the read: a folder that became a symbolic link while the runner read gives no entry
    if (!realFolders(root, rel)) return null;
    return { mode: (fst.mode & 0o100) !== 0 ? "100755" : "100644", bytes: Buffer.concat(chunks) };
  } finally { closeSync(fd); }
}

/** git's order of the entries of a tree: by name, with "/" after the name of a subtree. */
const treeOrder = (a, b) => Buffer.compare(Buffer.from(a.mode === "40000" ? `${a.name}/` : a.name), Buffer.from(b.mode === "40000" ? `${b.name}/` : b.name));

/** Writes the tree of `node` ({name: entry or node}) into the store. Gives its id, or null for a node with no entry. */
function writeNode(store, node) {
  const entries = [];
  for (const [name, v] of node) {
    if (v instanceof Map) { const id = writeNode(store, v); if (id) entries.push({ mode: "40000", name, id }); }
    else entries.push({ mode: v.mode, name, id: v.id });
  }
  if (!entries.length) return null;
  entries.sort(treeOrder);
  return writeObject(store, "tree", Buffer.concat(entries.map((e) => Buffer.concat([Buffer.from(`${e.mode} ${e.name}\0`), Buffer.from(e.id, "hex")]))));
}

/** True for a path that the runner never takes from the worktree: one with a segment `.git` in any letter case, or a segment that
 *  is empty, `.` or `..`. */
const refused = (rel) => rel.split("/").some((p) => !p || p === "." || p === ".." || p.toLowerCase() === ".git");

/** The tree of the agent's worktree, written into the store as files only (R4). The paths are the files of `start` (the commit
 *  that the worktree started from) and each file that git lists as untracked and not ignored, with the store as its git
 *  directory: so git reads the store's config only, never the worktree's `.git`, and it runs no hook, filter or fsmonitor
 *  (GIT_SAFE_ARGS). The runner reads each file itself (readEntry). A gitlink of `start` stays as it was. A path that git cannot
 *  give as UTF-8 text is not taken. Gives the tree's id. */
export async function snapshotTree({ store, worktree, start, run = execFile, env = {} }) {
  const format = await gitSafe(run, store, ["rev-parse", "--show-object-format"], env);
  if (format.code !== 0 || format.stdout.trim() !== "sha1") throw new Error("the store is not a SHA-1 repository");
  const tracked = await gitSafe(run, store, ["ls-tree", "-r", "-z", "--full-tree", start], env);
  if (tracked.code !== 0) throw new Error(`git ls-tree failed: ${String(tracked.stderr).trim().split("\n").pop() ?? ""}`);
  const others = await gitSafe(run, store, ["--git-dir", store, "--work-tree", worktree, "-c", "core.excludesFile=/dev/null",
    "-c", "core.untrackedCache=false", "ls-files", "-z", "--others", "--exclude-standard"], env);
  if (others.code !== 0) throw new Error(`git ls-files failed: ${String(others.stderr).trim().split("\n").pop() ?? ""}`);
  const root = new Map();
  const put = (rel, entry) => {
    const parts = rel.split("/");
    let node = root;
    for (const p of parts.slice(0, -1)) {
      let next = node.get(p);
      if (!(next instanceof Map)) { next = new Map(); node.set(p, next); }
      node = next;
    }
    node.set(parts[parts.length - 1], entry);
  };
  const paths = new Set();
  for (const line of tracked.stdout.split("\0")) {
    const m = /^(\d{6}) (\w+) ([0-9a-f]{40})\t([\s\S]+)$/.exec(line);
    if (!m || refused(m[4])) continue;
    if (m[1] === "160000") put(m[4], { mode: "160000", id: m[3] });   // a submodule's commit: not a file of the worktree
    else paths.add(m[4]);
  }
  for (const rel of others.stdout.split("\0")) if (rel && !rel.endsWith("/") && !refused(rel) && !rel.includes("�")) paths.add(rel);
  for (const rel of [...paths].sort()) {
    const e = readEntry(worktree, rel);
    if (e) put(rel, { mode: e.mode, id: writeObject(store, "blob", e.bytes) });
  }
  return writeNode(store, root) ?? writeObject(store, "tree", Buffer.alloc(0));
}

/** The config arguments of a signed commit with the runner's own key (R4): SSH signing with the key file, the agent account as
 *  author and committer. */
export const signingArgs = (signing) => ["-c", "gpg.format=ssh", "-c", `user.signingkey=${signing.key}`, "-c", "gpg.ssh.program=ssh-keygen",
  "-c", `user.name=${signing.name}`, "-c", `user.email=${signing.email}`, "-c", "commit.gpgsign=true"];

/** A commit of `tree` with `parents`, made and signed in the store with the runner's own key. Gives its id. */
export async function signedCommit({ store, tree, parents, message, signing, run = execFile, env = {} }) {
  const r = await gitSafe(run, store, [...signingArgs(signing), "commit-tree", "-S", tree, ...parents.flatMap((p) => ["-p", p]), "-m", message], env);
  if (r.code !== 0) throw new Error(`the signed commit failed: ${String(r.stderr).trim().split("\n").pop() ?? ""}`);
  return r.stdout.trim();
}

/** The merge of `base` into `head` in the store (R5): {tree} when it merges clean, {conflict: true} when it does not. */
export async function mergeTree({ store, head, base, run = execFile, env = {} }) {
  const r = await gitSafe(run, store, ["merge-tree", "--write-tree", "--no-messages", head, base], env);
  if (r.code === 0) return { tree: r.stdout.trim().split("\n")[0] };
  if (r.code === 1) return { conflict: true };
  throw new Error(`git merge-tree failed: ${String(r.stderr).trim().split("\n").pop() ?? ""}`);
}

// ---------- [roles] god ----------
// The Python program that reads [roles] god of a TOML text on its standard input. It prints one JSON line: {"god": [...]} or
// {"error": "..."}. A list of another shape is an error, so the runner fails closed.
export const GOD_PY = `
import json, sys
try:
    import tomllib
except BaseException as e:
    print(json.dumps({"error": "tomllib is not importable: %s" % e})); sys.exit(0)
try:
    data = tomllib.loads(sys.stdin.buffer.read().decode("utf-8"))
    roles = data.get("roles", {})
    if not isinstance(roles, dict):
        raise ValueError("[roles] is not a table")
    god = roles.get("god", [])
    if not isinstance(god, list) or not all(isinstance(x, str) for x in god):
        raise ValueError("[roles] god is not a list of strings")
    print(json.dumps({"god": god}))
except BaseException as e:
    print(json.dumps({"error": str(e) or type(e).__name__}))
`;

/** [roles] god of a sdd/sdd.toml text. `text` null means no file: an empty list. Gives {god} or {error}. */
export async function godList({ text, run = execFile, python = "python3", env = process.env }) {
  if (text == null) return { god: [] };
  const r = await run(python, ["-I", "-B", "-c", GOD_PY], { env: gitEnv(env), input: text });
  let out;
  try { out = JSON.parse(String(r.stdout ?? "").trim().split("\n").pop() ?? ""); } catch { out = null; }
  if (r.code !== 0 || !out || typeof out !== "object") return { error: `python exited ${r.code}` };
  if (typeof out.error === "string") return { error: out.error };
  return Array.isArray(out.god) && out.god.every((g) => typeof g === "string") ? { god: out.god } : { error: "no list" };
}

const fold = (s) => String(s ?? "").normalize("NFC").toLowerCase();
/** True when the list names the login, compared casefolded (R4). */
export const listsLogin = (god, login) => Array.isArray(god) && !!login && god.some((g) => fold(g) === fold(login));

/** sdd/sdd.toml at `rev` of the store: its text, or null when the commit has no such file. Throws when the store cannot read it. */
export async function tomlAt({ store, rev, run = execFile, env = {} }) {
  const exists = await gitSafe(run, store, ["cat-file", "-e", `${rev}^{commit}`], env);
  if (exists.code !== 0) throw new Error(`the commit ${rev} is not in the store`);
  const ls = await gitSafe(run, store, ["ls-tree", "-z", rev, "--", "sdd/sdd.toml"], env);
  if (ls.code !== 0) throw new Error("git ls-tree failed");
  if (!ls.stdout.length) return null;
  if (!/^100(644|755) blob /.test(ls.stdout)) throw new Error("sdd/sdd.toml is not a file");
  const show = await gitSafe(run, store, ["cat-file", "blob", `${rev}:sdd/sdd.toml`], env);
  if (show.code !== 0) throw new Error("git cat-file failed");
  return show.stdout;
}
