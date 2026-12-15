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
import { execFile, gitEnv, gitSafe, sameLogin } from "./runner_merge.mjs";

/** The time that the probe may run. */
export const PROBE_TIMEOUT_MS = 60 * 1000;
/** The four results of the probe, in their order. Each is true when the probe could do the thing. */
export const PROBE_RESULTS = ["read_file", "read_env", "read_memory", "write_file"];

// The probe. It runs in the agent's place, through the operator's wrapper. Its argument is one JSON object: {file, key, gitProbe,
// pid}. It prints one JSON line with the four results. read_file is true when it can read the runner-only file or the runner's
// signing key. read_env and read_memory are true when the probe can send signal 0 to the runner's process: only the same OS user
// or the superuser may, and that user can read the process's environment and memory (for example with a debugger when the
// ptrace rules allow it, or through the files of the process). On Linux the probe also tries /proc/<pid>/environ and
// /proc/<pid>/mem. The Yama ptrace rule (ptrace_scope 1) refuses the open of /proc/<pid>/mem to a process that is not an
// ancestor, even of the same user, so the open alone would hide a shared OS user (fail closed: either test makes it true).
export const PROBE_JS = `
import { closeSync, constants, existsSync, openSync, readFileSync } from "node:fs";
const a = JSON.parse(process.argv[process.argv.length - 1]);
const can = (f) => { try { f(); return true; } catch { return false; } };
const proc = existsSync("/proc/self/environ");
const signal = () => can(() => process.kill(a.pid, 0));
const out = {
  read_file: can(() => readFileSync(a.file)) || (!!a.key && can(() => readFileSync(a.key))),
  read_env: signal() || (proc && can(() => readFileSync("/proc/" + a.pid + "/environ"))),
  read_memory: signal() || (proc && can(() => closeSync(openSync("/proc/" + a.pid + "/mem", "r")))),
  write_file: can(() => closeSync(openSync(a.file, constants.O_WRONLY | constants.O_APPEND)))
    || can(() => closeSync(openSync(a.gitProbe, "wx"))),
};
process.stdout.write(JSON.stringify(out) + "\\n");
`;

/** The mark in the command line of the kill check's sleeper. A test's isolation.killAll can find the sleeper by this mark. */
export const KILL_CHECK_MARK = "cyberos-runner-kill-check";
// The kill check's two programs (CommonJS, so the probe's test double does not answer them). The first starts a sleeper that
// leaves its process group, and prints its pid. The second prints "alive" or "gone" for a pid.
const SLEEPER_JS = `const { spawn } = require("node:child_process");
const c = spawn(process.execPath, ["-e", "setTimeout(() => {}, 30000)", "${KILL_CHECK_MARK}"], { detached: true, stdio: "ignore" });
c.unref(); process.stdout.write(String(c.pid) + "\\n");`;
const ALIVE_JS = `const pid = Number(process.argv[1]);
let alive = true;
try { process.kill(pid, 0); } catch (e) { alive = e.code === "EPERM"; }
process.stdout.write(alive ? "alive\\n" : "gone\\n");`;

/** The start check of isolation.killAll (R1). Through the wrapper, the runner starts a sleeper that leaves its process group. Then
 *  it runs killAll, and through the wrapper it reads whether the sleeper lives. Gives {ok, why}. `ok` is true only when killAll
 *  exited with code 0 and the sleeper is gone. */
export async function checkKillAll({ wrapper, node = "node", killAll, run = execFile, env = {}, timeoutMs = PROBE_TIMEOUT_MS }) {
  const inPlace = (args) => run(wrapper[0], [...wrapper.slice(1), node, ...args], { env, timeoutMs });
  const s = await inPlace(["-e", SLEEPER_JS]);
  const pid = Number(String(s.stdout ?? "").trim());
  if (s.code !== 0 || !Number.isSafeInteger(pid) || pid <= 0) return { ok: false, why: `the kill check could not start its sleeper (exit ${s.code})` };
  const k = await run(killAll[0], killAll.slice(1), { env, timeoutMs });
  const a = await inPlace(["-e", ALIVE_JS, String(pid)]);
  const state = String(a.stdout ?? "").trim();
  if (k.code !== 0) return { ok: false, why: `isolation.killAll exited with code ${k.code}` };
  if (a.code !== 0 || state !== "gone") return { ok: false, why: `a process remained after isolation.killAll (${state || `exit ${a.code}`})` };
  return { ok: true, why: "" };
}

/** The mark in the arguments of the separation check's programs (checkSeparateUsers). */
export const SEPARATE_CHECK_MARK = "cyberos-runner-separate-check";
// The separation check's three programs (CommonJS). The first writes a marker, mode 0600, into its home folder and its temporary
// folder, and prints both paths. The second prints which paths it can read and whether its home folder is empty. The third
// deletes the paths.
const MARK_WRITE_JS = `const os = require("node:os"), fs = require("node:fs"), path = require("node:path"), c = require("node:crypto");
const n = ".cyberos-separate-" + c.randomUUID();
const ps = [path.join(os.homedir(), n), path.join(os.tmpdir(), n)];
for (const p of ps) fs.writeFileSync(p, "marker\\n", { mode: 0o600, flag: "wx" });
process.stdout.write(JSON.stringify(ps) + "\\n");`;
const MARK_READ_JS = `const os = require("node:os"), fs = require("node:fs");
const ps = JSON.parse(process.argv[1]);
const readable = ps.filter((p) => { try { fs.readFileSync(p); return true; } catch { return false; } });
let homeEmpty = false;
try { homeEmpty = fs.readdirSync(os.homedir()).length === 0; } catch {}
process.stdout.write(JSON.stringify({ readable, homeEmpty }) + "\\n");`;
const MARK_CLEAN_JS = `const fs = require("node:fs");
for (const p of JSON.parse(process.argv[1])) { try { fs.rmSync(p, { force: true }); } catch {} }`;

/** The start check that the coding agent and the review session do not share an OS user (review M-3 of f784dd515). Through
 *  `wrapper` a program writes a marker into its home folder and its temporary folder. Through `reviewWrapper` a program tries to
 *  read both markers and reads its own home folder. Gives {ok, why}. `ok` is true only when the review program read no marker and
 *  found its home folder empty. The runner deletes the markers through `wrapper` in each case. `reviewEnv` is the environment of
 *  the program through `reviewWrapper`: the review session's environment, with no HOME. */
export async function checkSeparateUsers({ wrapper, reviewWrapper, node = "node", run = execFile, env = {}, reviewEnv = env, timeoutMs = PROBE_TIMEOUT_MS }) {
  const via = (w, args, e = env) => run(w[0], [...w.slice(1), node, ...args, SEPARATE_CHECK_MARK], { env: e, timeoutMs });
  const w = await via(wrapper, ["-e", MARK_WRITE_JS]);
  let paths;
  try { paths = JSON.parse(String(w.stdout ?? "").trim()); } catch { paths = null; }
  if (w.code !== 0 || !Array.isArray(paths) || paths.length !== 2 || !paths.every((p) => typeof p === "string")) {
    return { ok: false, why: `the separation check could not write its markers (exit ${w.code})` };
  }
  try {
    const r = await via(reviewWrapper, ["-e", MARK_READ_JS, JSON.stringify(paths)], reviewEnv);
    let out = null;
    try { out = JSON.parse(String(r.stdout ?? "").trim()); } catch { out = null; }
    if (r.code !== 0 || !out || !Array.isArray(out.readable)) return { ok: false, why: `the separation check could not run through isolation.reviewWrapper (exit ${r.code})` };
    if (out.readable.length) return { ok: false, why: "the review session can read a file in the coding agent's home or temporary folder" };
    if (out.homeEmpty !== true) return { ok: false, why: "the review session's home folder is not empty" };
    return { ok: true, why: "" };
  } finally {
    await via(wrapper, ["-e", MARK_CLEAN_JS, JSON.stringify(paths)]);
  }
}

/** Reads, through the review wrapper, whether the review session's home folder is empty (review L-4 of d4acad365). The runner
 *  reads it before each review session. Gives true only when the program ran and found the folder empty. */
export async function reviewHomeEmpty({ reviewWrapper, node = "node", run = execFile, env = {}, timeoutMs = PROBE_TIMEOUT_MS }) {
  const r = await run(reviewWrapper[0], [...reviewWrapper.slice(1), node, "-e", MARK_READ_JS, "[]", SEPARATE_CHECK_MARK], { env, timeoutMs });
  let out;
  try { out = JSON.parse(String(r.stdout ?? "").trim()); } catch { out = null; }
  return r.code === 0 && !!out && out.homeEmpty === true;
}

/** Runs the probe in the agent's place (R1).
 *  - `wrapper` is the operator's wrapper command. `node` is the Node program in the agent's place.
 *  - `runnerDir` is a folder of the runner (the store). `cwd` is a folder of the agent (the worktrees).
 *  - `key` is the runner's signing key file. The probe must not read it.
 *  Gives {isolated, results, why}. `isolated` is true only when the probe ran and each of its four results is false. */
export async function probeIsolation({ wrapper, node = "node", runnerDir, cwd, key = null, run = execFile, pid = process.pid, env = {}, timeoutMs = PROBE_TIMEOUT_MS }) {
  mkdirSync(runnerDir, { recursive: true, mode: 0o700 });
  const dir = mkdtempSync(join(runnerDir, ".cyberos-probe-"));   // mode 0700
  const file = join(dir, "runner-only");
  const gitProbe = join(runnerDir, `.cyberos-probe-${randomUUID()}`);
  writeFileSync(file, `runner only ${randomUUID()}\n`, { mode: 0o600 });
  try {
    const r = await run(wrapper[0], [...wrapper.slice(1), node, "--input-type=module", "-e", PROBE_JS, JSON.stringify({ file, key, gitProbe, pid })],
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
/** Writes one git object as a loose object of the store, and gives its id. The store uses SHA-1 (snapshotTree checks it). The
 *  runner does not write an object that is in the store already. */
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

/** The largest file that the runner takes from the worktree. A larger file fails the delivery (fail closed). */
export const SNAPSHOT_FILE_MAX = 100 * 1024 * 1024;

/** True when the error says that the path does not exist. Only that error means that the agent deleted the file. */
const gone = (e) => e?.code === "ENOENT" || e?.code === "ENOTDIR";

/** True when each folder on the way from `root` to the parent of `rel` is a real folder, not a symbolic link. A folder that does
 *  not exist gives false. Another error throws. */
function realFolders(root, rel) {
  const parts = rel.split("/");
  let at = root;
  for (const p of parts.slice(0, -1)) {
    at = join(at, p);
    let st;
    try { st = lstatSync(at); } catch (e) { if (gone(e)) return false; throw e; }
    if (!st.isDirectory()) return false;
  }
  return true;
}

/** One path of the worktree as a tree entry, read as a file only (R4).
 *  - A symbolic link gives its text. The runner does not follow it.
 *  - The runner opens a regular file with O_NOFOLLOW.
 *  - A path that does not exist, or a path under a folder that is a symbolic link, gives null: the agent deleted it.
 *  - A file with more than one hard link, a file larger than SNAPSHOT_FILE_MAX, a file that changed while the runner read it, and
 *    each other read error throw. So the delivery fails closed. */
function readEntry(root, rel) {
  if (!realFolders(root, rel)) return null;
  const path = join(root, rel);
  let st;
  try { st = lstatSync(path); } catch (e) { if (gone(e)) return null; throw e; }
  if (st.isSymbolicLink()) {
    try { return { mode: "120000", bytes: readlinkSync(path, { encoding: "buffer" }) }; } catch (e) { if (gone(e)) return null; throw e; }
  }
  if (!st.isFile()) return null;   // a FIFO, a socket or a device file is not content
  let fd;
  try { fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | (constants.O_NONBLOCK ?? 0)); } catch (e) { if (gone(e)) return null; throw e; }
  try {
    const fst = fstatSync(fd);
    if (!fst.isFile() || fst.ino !== st.ino || fst.dev !== st.dev) throw new Error(`${rel} changed while the runner read it`);
    // a hard link can name a file of the runner (its signing key, for example): the runner takes no such file
    if (fst.nlink !== 1) throw new Error(`${rel} has ${fst.nlink} hard links`);
    if (fst.size > SNAPSHOT_FILE_MAX) throw new Error(`${rel} is larger than ${SNAPSHOT_FILE_MAX} bytes`);
    const chunks = [];
    const buf = Buffer.alloc(1 << 16);
    let total = 0;
    for (let n; (n = readSync(fd, buf, 0, buf.length, null)) > 0;) {
      total += n;
      if (total > SNAPSHOT_FILE_MAX) throw new Error(`${rel} is larger than ${SNAPSHOT_FILE_MAX} bytes`);
      chunks.push(Buffer.from(buf.subarray(0, n)));
    }
    // the folders again after the read: a folder that became a symbolic link while the runner read fails the delivery
    if (!realFolders(root, rel)) throw new Error(`a folder of ${rel} changed while the runner read it`);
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

/** The characters that HFS+ ignores in a name (git's is_hfs_dotgit), and the zero-width characters. */
const IGNORED_CHARS = /[\u200b-\u200f\u202a-\u202e\u206a-\u206f\ufeff]/g;
/** True for a segment that a file system can read as `.git` (git verify_path): `.git` in any letter case, with ignored characters
 *  (HFS+), or with trailing dots or spaces, or with an NTFS stream name (`:`), or the short name `git~1` (NTFS). A segment with a
 *  backslash is also refused, because Windows reads the backslash as a folder separator. */
export const dotGit = (seg) => seg.includes("\\") || /^(\.git|git~1)[. ]*(:|$)/.test(seg.replace(IGNORED_CHARS, "").toLowerCase());
/** True for a path that the runner never takes from the worktree: one with a segment that dotGit() refuses, or a segment that is
 *  empty, `.` or `..`. */
export const refused = (rel) => rel.split("/").some((p) => !p || p === "." || p === ".." || dotGit(p));

/** Writes the tree of the agent's worktree into the store as files only (R4), and gives the tree's id.
 *  - The paths are the files of `start` (the commit that the worktree started from) and each file that git lists as untracked
 *    and not ignored.
 *  - git runs with the store as its git folder. So git reads only the store's config, never the worktree's `.git`, and it runs
 *    no hook, filter or fsmonitor (GIT_SAFE_ARGS).
 *  - The runner reads each file itself (readEntry).
 *  - A gitlink of `start` stays as it was. The runner does not take a path that git cannot give as UTF-8 text. */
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
  for (const rel of others.stdout.split("\0")) if (rel && !rel.endsWith("/") && !refused(rel) && !rel.includes("\uFFFD")) paths.add(rel);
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

/** True when the list names the login, compared casefolded (R4). */
export const listsLogin = (god, login) => Array.isArray(god) && god.some((g) => sameLogin(g, login));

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
