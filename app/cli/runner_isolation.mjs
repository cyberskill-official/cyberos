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
// - The review session's folder (exportTree). The runner writes the files of the head commit from the tree and the blobs. It does not
//   use `git archive` or a checkout, because the two apply the .gitattributes of the commit, and the coding agent writes that file.
// - The [roles] god check (R4). The runner reads `[roles] god` of sdd/sdd.toml with Python's tomllib. A missing file, or a file with
//   no [roles] god, gives an empty list. A file that the runner cannot read or parse gives an error, and the caller refuses.
// Standard library only. Security-sensitive (key handling and access rules): reviewed at high effort.
import { createHash, randomUUID } from "node:crypto";
import { chmodSync, closeSync, constants, existsSync, fchmodSync, fstatSync, lstatSync, mkdirSync, mkdtempSync, openSync, readSync, readlinkSync,
  renameSync, rmSync, writeFileSync, writeSync } from "node:fs";
import { join } from "node:path";
import { TextDecoder } from "node:util";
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

// ---------- the review session's folder ----------
/** The limits of what the review session gets. When the head commit passes a limit, the review fails and no session starts.
 *  - entries: the number of entries of the head commit's tree.
 *  - bytes: the bytes of the files in the folder.
 *  - listed: the length of each list of paths.
 *  - diff: the bytes of the file with the whole diff. */
export const REVIEW_LIMITS = { entries: 200_000, bytes: 4 * 1024 * 1024 * 1024, listed: 10_000, diff: 1024 * 1024 * 1024 };
/** The longest link text that the session gets. The runner gives a longer one as null. */
const LINK_TEXT_MAX = 4096;
/** The most bytes that git ls-tree may give for one entry, as a mean: the runner holds the list of entries in memory. */
const ENTRY_BYTES_MAX = 512;

/** Reads the output of `git cat-file --batch` for `wanted` ({id, size, start(), data(bytes), end()}, in the order of the
 *  request) and gives each object's bytes to its entry as they come. An answer that is not the wanted object throws. git itself does
 *  not compare the bytes with the object id here, so the reader does it. An id has 40 characters in a sha1 store, 64 in a sha256
 *  store. */
function batchReader(wanted) {
  let at = 0, hash = null, left = -1, head = Buffer.alloc(0);   // left: the bytes of the object that did not come yet; -1: its header is next
  return {
    done: () => at === wanted.length && left === -1 && head.length === 0,
    push(chunk) {
      let b = chunk;
      while (b.length) {
        const w = wanted[at];
        if (left === -1) {
          const nl = b.indexOf(10);
          head = Buffer.concat([head, nl < 0 ? b : b.subarray(0, nl)]);
          if (nl < 0) { if (head.length > 200) throw new Error("git cat-file gave a wrong answer"); return; }
          if (!w || head.toString("latin1") !== `${w.id} blob ${w.size}`) throw new Error(`git cat-file did not give the object ${w?.id ?? "(none)"}`);
          head = Buffer.alloc(0); left = w.size; b = b.subarray(nl + 1);
          hash = createHash(w.id.length === 64 ? "sha256" : "sha1").update(`blob ${w.size}\0`);
          w.start();
        } else if (left > 0) {
          const part = b.subarray(0, left);
          hash.update(part); w.data(part); left -= part.length; b = b.subarray(part.length);
        } else {
          if (b[0] !== 10) throw new Error("git cat-file gave a wrong answer");   // the line end after the object
          if (hash.digest("hex") !== w.id) throw new Error(`git cat-file gave wrong bytes for the object ${w.id}`);
          w.end(); at += 1; left = -1; b = b.subarray(1);
        }
      }
    },
  };
}

/** Writes the files of the commit or tree `rev` of the store into the new empty folder `dir`, byte for byte.
 *  - The runner reads the tree with `git ls-tree` and the blobs with `git cat-file --batch`. The two apply no attribute, no filter
 *    and no line-end conversion. So a .gitattributes of the commit hides no file and changes no file.
 *  - A file gets mode 0644, or 0755 when it is executable. A folder gets 0755. The umask changes nothing.
 *  - The runner writes no symbolic link, no submodule and no path that refused() refuses. So nothing in the folder leads out of
 *    it. `notWritten` names each one: {path, kind, target}. The target is the text of the link, or the commit of the submodule.
 *  - Each file is new (O_EXCL). When a file system takes two names as one name, no file hides another: the export fails.
 *  - The bytes go to the files as they come, so the runner does not hold the files in memory. The runner compares the bytes of
 *    each blob with its id.
 *  Gives {failed, notWritten}. `failed` says why the folder is not complete (a limit, or a file that cannot be written), else it
 *  is null. A git command that fails throws. */
export async function exportTree({ store, rev, dir, limits = REVIEW_LIMITS, run = execFile, env = {} }) {
  const no = (failed) => ({ failed, notWritten: [] });
  const gitError = (what, r) => new Error(`git ${what} failed: ${String(r.stderr).trim().split("\n").pop() ?? ""}`);
  const chunks = [];
  let size = 0, over = false;
  const ls = await gitSafe(run, store, ["ls-tree", "-r", "-z", "-l", "--full-tree", rev], env, { onStdout: (d) => {
    size += d.length; chunks.push(d);
    over = size > limits.entries * ENTRY_BYTES_MAX;
    return !over;
  } });
  if (over) return no(`the tree of the head commit is over the limit of ${limits.entries} entries`);
  if (ls.code !== 0) throw gitError("ls-tree", ls);
  const list = Buffer.concat(chunks);
  const notWritten = [], wanted = [], folders = new Set([""]);
  let entries = 0, bytes = 0;
  const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  for (let from = 0, to; from < list.length; from = to + 1) {
    to = list.indexOf(0, from);
    if (to < 0) throw new Error("git ls-tree gave a wrong answer");
    const line = list.subarray(from, to), tab = line.indexOf(9);
    const m = /^(\d{6}) (blob|commit) ([0-9a-f]{40}|[0-9a-f]{64}) +(\d+|-)$/.exec(line.subarray(0, Math.max(tab, 0)).toString("latin1"));
    if (!m) throw new Error("git ls-tree gave a wrong answer");
    const [, mode, type, id, length] = m, name = line.subarray(tab + 1);
    entries += 1;
    if (entries > limits.entries) return no(`the tree of the head commit is over the limit of ${limits.entries} entries`);
    let path = null;
    try { path = utf8.decode(name); } catch { /* not UTF-8 text */ }
    const safe = path !== null && !refused(path);
    if (!safe || type === "commit" || mode === "120000") {
      const e = { path: path ?? name.toString("utf8"), kind: !safe ? "unsafe_path" : type === "commit" ? "submodule" : "symbolic_link",
        target: safe && type === "commit" ? id : null };
      notWritten.push(e);
      if (notWritten.length > limits.listed) return no(`the head commit is over the limit of ${limits.listed} entries that the runner does not write as files`);
      if (e.kind === "symbolic_link" && Number(length) <= LINK_TEXT_MAX) {
        const text = [];
        wanted.push({ id, size: Number(length), start() {}, data(b) { text.push(Buffer.from(b)); }, end() { e.target = Buffer.concat(text).toString("utf8"); } });
      }
      continue;
    }
    if (length === "-") throw new Error("git ls-tree gave a wrong answer");
    bytes += Number(length);
    if (bytes > limits.bytes) return no(`the files of the head commit are over the limit of ${limits.bytes} bytes`);
    let fd = null;
    const at = (what, f) => { try { return f(); } catch (e) { throw Object.assign(new Error(`${what} is not writable: ${e?.code ?? e}`), { exportFile: true }); } };
    wanted.push({ id, size: Number(length),
      start: () => at(path, () => {
        const parts = path.split("/").slice(0, -1);
        for (let i = 1; i <= parts.length; i += 1) {
          const folder = parts.slice(0, i).join("/");
          if (folders.has(folder)) continue;
          mkdirSync(join(dir, folder)); chmodSync(join(dir, folder), 0o755);
          folders.add(folder);
        }
        fd = openSync(join(dir, path), constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
        fchmodSync(fd, (Number.parseInt(mode, 8) & 0o100) !== 0 ? 0o755 : 0o644);
      }),
      data: (b) => at(path, () => { for (let n = 0; n < b.length;) n += writeSync(fd, b, n); }),
      end: () => at(path, () => { closeSync(fd); fd = null; }),
      close: () => { if (fd !== null) closeSync(fd); } });
  }
  if (!wanted.length) return { failed: null, notWritten };
  const reader = batchReader(wanted);
  let error = null;
  const cat = await gitSafe(run, store, ["cat-file", "--batch"], env, { input: wanted.map((w) => `${w.id}\n`).join(""), onStdout: (d) => {
    try { reader.push(d); return true; } catch (e) { error = e; return false; }
  } });
  for (const w of wanted) w.close?.();
  if (error?.exportFile) return no(error.message);
  if (error) throw error;
  if (cat.code !== 0 || !reader.done()) throw gitError("cat-file", cat);
  return { failed: null, notWritten };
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
