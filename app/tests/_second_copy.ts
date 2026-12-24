// The source half of the test for two copies of one request that arrive at the same time (item second-copy-false-refusal, PRG-4592;
// spec REQ-UI-03 (7)). It reads the body of each database function that looks for a stored answer (REPLAYS) and follows each path. A path
// is late when, with no look between, it first waits for another transaction and then refuses, or gives an answer that is not the
// stored one. On such a path the second copy waits for the first copy, reads what the first copy changed, and gets a false refusal.
//
// A path is safe when it takes a lock in exclusive mode (or writes a row) and then looks for the stored answer: from there on, the
// first copy is either done, and its answer was given, or it did not start its work. A wait on a shared lock does not make a path safe,
// because the other copy can have the same shared lock. A path ends where the function stores its answer or a row with the request id:
// there the second copy stops on the unique key (503 core:request_in_progress), and its next copy gets the stored answer.
// The exclusive wait for the owner lock has a time limit, so it can refuse before the look: see core:owner_lock_busy in the limits.
//
// Three waits have their refusal in the same statement: a helper that locks and refuses, an update that ends a range on a row that is
// ended already (the trigger range_end_guard refuses it), and an insert whose unique_violation is handled. Each is late on a path that
// is not safe.
//
// Limits. It does not compare the lock of a path with the lock of the first copy: it takes each exclusive lock as one that both copies
// ask for. It does not know if the first copy makes a check fail, so a function whose refusal does not depend on its own effect is an
// exception by name in the test. It does not follow dynamic SQL, or a trigger other than range_end_guard. A loop body is read one time.
// It sees another answer only where the return statement builds it. A body that the reader cannot read to its last word is an error,
// never a pass.
//
// It does not see a refusal that comes in place of the wait. The exclusive wait for the owner lock (the helper owner_lock) has a limit of
// 0.8 seconds. When the first copy does not end in that time, the second copy gets core:owner_lock_busy before it looks. Two
// functions give the same refusal with no wait: propose_god_act for set_maintenance, and approve_god_act. They give it when they find
// too late that they need the exclusive mode of a lock: the owner lock or the lock of the maintenance window. The refusal says that
// nothing changed, and it asks for a new try in a moment. The next copy gets the first answer. This is approved behaviour (ADR-015
// point 2, T-OWNER01-03).
//
// It does not count an insert as a wait when nothing handles its unique_violation, or when it says "on conflict". Such an insert waits
// for the first copy on any unique key. On the request id the second copy gets 503 core:request_in_progress. On another key it gets a
// 500, and that is a fault. Migration 0237 repaired the two functions that had it: create_generation_contract and set_runner. In each
// other function an exclusive lock comes first, or the key is new in each call, or the insert says "on conflict".
//
// It does not see a check that runs before the first exclusive wait, or in a function that has no such wait. The first copy can be done
// between the look and that check. A scan for this kind gave about 30 false results and did not see recover_owner, so no test looks for
// it. An agent read the bodies by hand for migration 0237. Read this list again when a function gets a new check:
// - repaired, the look now comes directly before the refusal: propose_god_act (an identity that runs unattended), first_owner,
//   recover_owner, approve_god_act (with a used act), set_entitlement_fetch (no lock);
// - no fault, the check reads what is written one time and stays: answer_question, apply_proposal, discard_proposal, create_revision,
//   deselect_context, gate1_approve, mark_ready, set_assumption_status, revoke_paired_credential, the export functions, and the party
//   check of approve_god_act;
// - no fault, the check reads a right or a state of the caller that the call does not change: add_member, admit_user,
//   register_service_identity, set_runner_stop, clear_runner_stop, stop_work_item, raise_request, request_decide, withdraw_request,
//   record_coverage_unit, set_answerable_person, set_profile_enabled, submit_delivery, rotate_service_credential, grant_god,
//   correct_god_entry, and the functions that call runner_of_actor;
// - no fault, only a GOD act lets the call change what the check reads, and the second copy stops in approve_god_act or in
//   propose_god_act: end_admission, retire_service_identity, revoke_god, remove_member of the caller;
// - no fault, an exclusive lock and a look come before each check of a state that the call changes: hand_over_org_admin,
//   cancel_owner_recovery, set_maintenance, create_direction_token;
// - no fault, save_draft stores a row of a conflict and refuses nothing;
// - no fault, each other function: before its first exclusive wait it reads only its input, the rights of the caller, and records that
//   the call does not change.
import { callGraph, reach, tokens, type Fn } from "./_owner_lock";

type Tok = ReturnType<typeof tokens>[number];
/** The functions that give the stored answer of a request id. */
export const REPLAYS = ["replay", "attachment_replay", "connector_replay"];
/** The calls that store the answer of a request id. */
const STORES = ["log_and_return", "god_log_and_return"];
/** The functions that each body calls in the same way. They wait only for a maintenance window or a move of the owner, or not at all. */
const COMMON = new Set([...REPLAYS, ...STORES, "owner_lock", "maintenance_guard", "maintenance_window_guard", "god_set_aside", "god_act_fn_done"]);
/** One late refusal: the text at the wait, and what ends the path there: a rule code, a called function `name()`, `update <table>`, or
 *  `answers <status>`. */
export type Late = { wait: string; end: string };
/** One path. `own`: it has an exclusive lock. `safe`: it then looked for the stored answer. `wait`: where it first waited. `facts`: the
 *  variables that an `if` with only that variable found true (+) or false (-), so `if v then` two times is one choice and not two. */
type Path = { own: boolean; safe: boolean; wait?: string; facts: readonly string[] };

const at = (t: Tok[], i: number) => t[i]?.v;
const isRaise = (t: Tok[], i: number) => at(t, i) === "raise" && !["notice", "warning", "info", "log", "debug"].includes(at(t, i + 1) ?? "");
const starts = (t: Tok[], i: number) => [";", "then", "else", "loop", "begin", ">"].includes(at(t, i - 1) ?? "");
const near = (t: Tok[], i: number) => t.slice(i, i + 9).map((x) => x.text ?? x.v).join(" ").slice(0, 110);
/** What the refusal or the answer at `i` says. */
const said = (t: Tok[], i: number) => {
  if (at(t, i) === "update") return `update ${at(t, i + 1)}`;
  if (at(t, i) !== "raise" && at(t, i) !== "return") return `${at(t, i)}()`;
  if (at(t, i + 1) === ";") return "raises again";
  const texts = statement(t, i).flatMap((x) => (x.text ? [x.text.replace(/^'|'$/g, "")] : []));
  return at(t, i) === "return" ? `answers ${texts[1]}` : /\[([A-Za-z0-9-]+(?::[a-z_]+)?)\]/.exec(texts[0] ?? "")?.[1] ?? near(t, i);
};
const statement = (t: Tok[], i: number) => { let e = i; while (e < t.length && at(t, e) !== ";") e++; return t.slice(i, e); };

/** The wait that the text at `i` makes: `own` for an exclusive lock or a write of a row, `shared` for a shared lock. */
function waitAt(t: Tok[], i: number): "own" | "shared" | undefined {
  if (t[i].k !== "word") return;
  const [w, n, n2] = [at(t, i), at(t, i + 1), at(t, i + 2)];
  if (w === "pg_advisory_xact_lock") return "own";
  if (w === "pg_advisory_xact_lock_shared") return "shared";
  if (w === "lock" && n === "table") return at(t, i + 4) === "row" && at(t, i + 5) === "share" ? undefined : "own";
  if (w === "for" && (n === "update" || (n === "no" && n2 === "key"))) return "own";
  if (w === "for" && (n === "share" || (n === "key" && n2 === "share"))) return "shared";
  if (w === "delete" && n === "from") return "own";
  if (w === "update" && !["for", "key", "do"].includes(at(t, i - 1) ?? "") && t[i + 1]?.k === "word") return "own";
}

/** Does the insert at `i` store the answer, or a row with the request id. */
function storesRequest(t: Tok[], i: number): boolean {
  if (at(t, i) !== "insert" || at(t, i + 1) !== "into") return false;
  if (at(t, i + 2) === "request_log") return true;
  const s = statement(t, i); const end = s.findIndex((x) => x.v === "values" || x.v === "select");
  return s.slice(0, end < 0 ? s.length : end).some((x) => x.v === "request_id");
}

/** The late refusals of each function that looks for a stored answer. `once` names the tables on which range_end_guard is a trigger. */
export function lateRefusals(fns: Fn[], once: ReadonlySet<string>): Map<string, Late[]> {
  const bodies = new Map<string, Tok[][]>();
  for (const f of fns) bodies.set(f.name, [...(bodies.get(f.name) ?? []), tokens(f.src)]);
  const calls = new Map([...callGraph(fns)].map(([k, v]) => [k, COMMON.has(k) ? new Set<string>() : new Set([...v].filter((x) => !COMMON.has(x)))]));
  const known = new Map<string, { waits: boolean; refuses: boolean }>();
  /** Can a called function wait, and can it refuse: itself or a function that it calls. */
  const helper = (name: string) => {
    let h = known.get(name);
    if (!h) {
      const all = [...reach(calls, name)].flatMap((x) => bodies.get(x)!);
      known.set(name, h = { waits: all.some((t) => t.some((_, i) => waitAt(t, i))), refuses: all.some((t) => t.some((_, i) => isRaise(t, i))) });
    }
    return h;
  };
  const out = new Map<string, Late[]>();
  for (const f of fns) {
    const t = tokens(f.src);
    if (f.trigger || REPLAYS.includes(f.name) || !t.some((x, i) => REPLAYS.includes(x.v) && at(t, i + 1) === "(")) continue;
    out.set(f.name, [...(out.get(f.name) ?? []), ...scan(f.name, t)]);
  }
  return out;

  function scan(name: string, t: Tok[]): Late[] {
    const late: Late[] = [];
    let paths: Path[] = [{ own: false, safe: false, facts: [] }];
    let ending = false;   // the statement ends its paths: return, raise
    const all = (...p: Path[][]) => [...new Map(p.flat().map((x) => [`${x.own}/${x.safe}/${x.wait ?? ""}/${x.facts}`, x])).values()];
    const refuse = (i: number, here = false) => {
      const p = paths.find((x) => !x.safe && (here || x.wait));
      if (p) late.push({ wait: p.wait ?? near(t, i), end: said(t, i) });
    };
    type Block = { kind: "if" | "case" | "loop" | "begin"; before: Path[]; ends: Path[]; start: number; handler: boolean; otherwise: boolean };
    /** The paths on which the variable is true (+) or false (-). */
    const given = (p: Path[], v: string, sign: "+" | "-") =>
      p.filter((x) => !x.facts.includes(`${sign === "+" ? "-" : "+"}${v}`)).map((x) => (x.facts.includes(`${sign}${v}`) ? x : { ...x, facts: [...x.facts, `${sign}${v}`].sort() }));
    const open: Block[] = [];
    let cases = 0;   // the open case expressions: their `end` closes no block
    for (let i = Math.max(0, t.findIndex((x) => x.v === "begin")); i < t.length; i++) {
      if (at(t, i) === ";") { if (ending) paths = []; ending = false; continue; }
      if (t[i].k !== "word") continue;
      const w = t[i].v; const n = at(t, i + 1); const b = open.at(-1);
      if (w === "case" && (cases || !starts(t, i))) { cases++; continue; }
      if (w === "end" && cases) { cases--; continue; }
      if (w === "begin" && (!open.length || starts(t, i))) { open.push({ kind: "begin", before: paths, ends: [], start: i, handler: false, otherwise: false }); continue; }
      if (w === "if" && starts(t, i)) {
        const v = at(t, i + 2) === "then" ? n : undefined;
        open.push({ kind: "if", before: v ? given(paths, v, "-") : paths, ends: [], start: i, handler: false, otherwise: false });
        if (v) { paths = given(paths, v, "+"); i++; }
        continue;
      }
      if (starts(t, i) && n === ":" && at(t, i + 2) === "=") paths = all(paths.map((p) => ({ ...p, facts: p.facts.filter((x) => x.slice(1) !== w) })));
      if (w === "case" && starts(t, i)) { open.push({ kind: "case", before: paths, ends: [], start: i, handler: false, otherwise: false }); continue; }
      if (w === "loop" && at(t, i - 1) !== "end") { open.push({ kind: "loop", before: paths, ends: [], start: i, handler: false, otherwise: false }); continue; }
      if (b?.kind === "if" && ["elsif", "elseif", "else"].includes(w) && starts(t, i)) { b.ends = all(b.ends, paths); b.otherwise ||= w === "else"; paths = b.before; continue; }
      if (b?.kind === "begin" && w === "exception" && starts(t, i)) { b.handler = true; b.ends = paths; b.before = all(b.before, paths); paths = []; continue; }
      if (b?.handler && w === "when" && (starts(t, i) || at(t, i - 1) === "exception")) {
        b.ends = all(b.ends, paths);
        const inserts = t.slice(b.start, i).some((x, k, a) => x.v === "insert" && a[k + 1]?.v === "into");
        const unique = inserts && t.slice(i, t.findIndex((x, k) => k > i && x.v === "then")).some((x) => x.v === "unique_violation" || x.v === "others");
        // the insert waited until the transaction that has the same key committed
        paths = unique ? all(b.before.map((p) => (p.safe ? p : { ...p, own: true, wait: "an insert whose unique_violation is handled" }))) : b.before;
        continue;
      }
      if (w === "end" && starts(t, i) && b) {
        open.pop();
        paths = b.kind === "begin" ? all(b.ends, paths) : all(b.ends, paths, b.otherwise ? [] : b.before);
        if (["if", "loop", "case"].includes(n ?? "")) i++;
        continue;
      }
      if (!paths.length) continue;
      if (REPLAYS.includes(w) && n === "(") { paths = all(paths.map((p) => ({ own: p.own, safe: p.safe || p.own, facts: p.facts }))); continue; }
      const h = n === "(" && bodies.has(w) && !COMMON.has(w) ? helper(w) : undefined;
      const wait = waitAt(t, i) ?? (h?.waits ? "own" : undefined);
      if (wait) paths = all(paths.map((p) => (p.safe ? p : { ...p, own: p.own || wait === "own", wait: p.wait ?? near(t, i) })));
      if (h?.refuses) refuse(i);
      if (w === "update" && wait && once.has(n!) && !/ is null( |$)/.test(statement(t, i).map((x) => x.v).join(" ").split(" where ")[1] ?? "")) refuse(i, true);
      if (isRaise(t, i)) { refuse(i); ending = true; }
      if (w === "return" && !["next", "query"].includes(n!)) {
        if (n === "jsonb_build_object") refuse(i);
        ending = true;
      }
      if (storesRequest(t, i) || (STORES.includes(w) && n === "(")) paths = [];
    }
    if (open.length) throw new Error(`${name}: the reader did not come to the end of the body`);
    return late;
  }
}
