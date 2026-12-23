// The static half of AC-64 (T-OWNER01-03; ADR-015 point 2): reads the body of each database function and follows each path through
// it. It answers four questions for a path that starts with no lock: does the function take a lock or write a row before it has the
// owner lock (early); does it read who the owner is, look for a stored answer or check the maintenance window there (unlocked: a check
// with no lock, revision v0.38); does it ask for an exclusive mode when it already has the shared mode of the same lock (upgrade);
// and does it take the lock of the maintenance window after the owner lock (late).
//
// Limits: it does not follow dynamic SQL. An `execute` counts as a write, except one that gives its answer to a variable or a loop and whose
// text has no word that writes or locks. A trigger is not followed: the statement that fires it is a write, which already needs the
// owner lock.

/** One database function: its name, its body and the names of the functions that exist. */
export type Fn = { name: string; src: string; trigger: boolean; service: boolean };
type Mode = "none" | "shared" | "exclusive";
type State = { maint: Mode; owner: Mode } | null;   // null: the path ended (return, raise)
export type Report = { early: string[]; unlocked: string[]; upgrade: string[]; late: string[] };
type Summary = Report & { exit: State };

type Tok = { k: "word" | "punct"; v: string; text?: string };
/** The body without its comments and with each text literal empty, as words and marks. */
export function tokens(src: string): Tok[] {
  const out: Tok[] = [];
  const re = /--[^\n]*|\/\*[\s\S]*?\*\/|\$([a-z_]*)\$[\s\S]*?\$\1\$|'(?:[^']|'')*'|"[^"]+"|[A-Za-z_][A-Za-z0-9_$.]*|[^\sA-Za-z_]/g;
  for (const m of src.matchAll(re)) {
    const t = m[0];
    if (t.startsWith("--") || t.startsWith("/*")) continue;
    if (t.startsWith("'") || t.startsWith("$") && t.length > 1) { out.push({ k: "punct", v: "''", text: t }); continue; }
    out.push(/^[A-Za-z_"]/.test(t) ? { k: "word", v: t.replace(/"/g, "").toLowerCase().replace(/^public\./, "") } : { k: "punct", v: t });
  }
  return out;
}

/** Is the `execute` at `i` a read: its answer goes to a variable or a loop, and its text has no word that writes or locks. */
export function dynamicRead(t: Tok[], i: number): boolean {
  let into = t[i - 1]?.v === "in"; let changes = false;   // `for r in execute ... loop` reads its rows
  for (; i < t.length && t[i].v !== ";" && t[i].v !== "loop"; i++) {
    if (t[i].v === "into") into = true;
    if (/\b(insert|update|delete|merge|truncate|share|lock)\b/i.test(t[i].text ?? "")) changes = true;
  }
  return into && !changes;
}
/** Is the word at `i` the table of the owner rows in a statement (not the type of a variable). */
const ownerTable = (t: Tok[], i: number) => t[i].v === "org_admins" && ["from", "join", "update", "into", "only"].includes(t[i - 1]?.v ?? "");

/** The checks that a function makes with no lock, other than a read of the owner: the stored answer and the maintenance window. */
const CHECKS = ["replay", "maintenance_window_check"];

const both = (a: State, b: State): State => {
  if (!a) return b;
  if (!b) return a;
  // the weaker of the two: what each path has
  const weaker = (x: Mode, y: Mode): Mode => x === y ? x : x === "none" || y === "none" ? "none" : "shared";
  return { maint: weaker(a.maint, b.maint), owner: weaker(a.owner, b.owner) };
};

/** The names that read the owner rows, directly or through a function they call: who the owner is, or if the owner holds GOD. */
function ownerReaders(fns: Fn[]): Set<string> {
  const calls = callGraph(fns);
  const reads = new Set(["is_org_admin"]);
  for (const f of fns) if (!f.trigger && tokens(f.src).some((_, i, t) => ownerTable(t, i))) reads.add(f.name);
  for (let more = true; more;) {
    more = false;
    for (const [n, c] of calls) if (!reads.has(n) && [...c].some((x) => reads.has(x))) { reads.add(n); more = true; }
  }
  return reads;
}

/** Which functions each function calls. */
export function callGraph(fns: Fn[]): Map<string, Set<string>> {
  const names = new Set(fns.map((f) => f.name));
  const g = new Map<string, Set<string>>();
  for (const f of fns) {
    const t = tokens(f.src); const c = g.get(f.name) ?? new Set<string>();
    t.forEach((x, i) => { if (x.k === "word" && t[i + 1]?.v === "(" && names.has(x.v) && x.v !== f.name && t[i - 1]?.v !== "into") c.add(x.v); });
    g.set(f.name, c);
  }
  return g;
}

/** The functions that `start` reaches by calls, itself included. */
export function reach(g: Map<string, Set<string>>, start: string): Set<string> {
  const seen = new Set([start]);
  for (const n of seen) for (const c of g.get(n) ?? []) seen.add(c);
  return seen;
}

/** The report of each function name, its overloads together. A path starts with no lock. */
export function ownerLockReport(fns: Fn[]): Map<string, Summary> {
  const names = new Set(fns.map((f) => f.name));
  const readers = ownerReaders(fns);
  const done = new Map<string, Summary>();
  const running = new Set<string>();

  function summary(name: string): Summary {
    const known = done.get(name);
    if (known) return known;
    if (running.has(name)) return { early: [], unlocked: [], upgrade: [], late: [], exit: { maint: "none", owner: "none" } };   // a recursion adds nothing
    running.add(name);
    const all = fns.filter((f) => f.name === name).map((f) => walk(name, tokens(f.src)));
    running.delete(name);
    const s: Summary = { early: all.flatMap((x) => x.early), unlocked: all.flatMap((x) => x.unlocked), upgrade: all.flatMap((x) => x.upgrade), late: all.flatMap((x) => x.late),
      exit: all.map((x) => x.exit).reduce(both) };
    done.set(name, s);
    return s;
  }

  function walk(self: string, t: Tok[]): Summary {
    const r: Report = { early: [], unlocked: [], upgrade: [], late: [] };
    let i = Math.max(0, t.findIndex((x) => x.v === "begin"));   // the first word of the body
    const returns: State[] = [];
    let st: State = { maint: "none", owner: "none" };
    const at = (n: number) => t[n]?.v;
    const near = () => t.slice(i, i + 8).map((x) => x.v).join(" ");
    const need = (what: string) => { if (st && st.owner === "none") r.early.push(`${what}: ${near()}`); };
    const check = (what: string) => { if (st && st.owner === "none") r.unlocked.push(`${what}: ${near()}`); };
    const ask = (mode: Mode) => {
      if (!st) return;
      if (mode === "exclusive" && st.owner === "shared") r.upgrade.push(near());
      st = { ...st, owner: st.owner === "exclusive" ? "exclusive" : mode };
    };
    const window = (mode: Mode = "shared") => {
      if (!st) return;
      if (st.owner !== "none" && st.maint === "none") r.late.push(near());
      if (mode === "exclusive" && st.maint === "shared") r.upgrade.push(near());
      st = { ...st, maint: st.maint === "exclusive" ? "exclusive" : mode };
    };

    /** The mode that the call at `i` asks for: true, a value, or no argument. */
    const argMode = (): Mode => {
      const a = at(i + 2);
      return a === ")" || a === "false" ? "shared" : "exclusive";
    };

    /** One word or mark in the text of a statement: what it does to the locks. */
    function event() {
      const w = at(i);
      if (!st || t[i].k !== "word") return;
      if (w === "lock" && at(i + 1) === "table") {
        if (at(i + 2) === "maintenance_windows") window(at(i + 4) === "exclusive" ? "exclusive" : "shared"); else need("table lock");
      } else if (/^pg_(try_)?advisory_/.test(w!)) {
        if (self !== "owner_lock") need("advisory lock");
      } else if (w === "for" && (at(i + 1) === "update" || at(i + 1) === "share" || (at(i + 1) === "no" && at(i + 2) === "key") || (at(i + 1) === "key" && at(i + 2) === "share"))) need("row lock");
      else if ((w === "insert" && at(i + 1) === "into") || (w === "delete" && at(i + 1) === "from") || (w === "merge" && at(i + 1) === "into")
        || (w === "update" && !["for", "key", "do"].includes(at(i - 1) ?? "") && t[i + 1]?.k === "word")) need("write");
      else if (w === "execute") { if (!dynamicRead(t, i)) need("dynamic SQL"); }
      else if (ownerTable(t, i)) check("owner row");
      else if (at(i + 1) === "(" && names.has(w!)) {
        if (w === "owner_lock") { ask(argMode()); return; }
        if (w === "maintenance_guard") { window(); ask(argMode()); return; }
        if (w === self) return;
        const s = summary(w!);
        if (st.owner === "none") {
          if (s.early.length) r.early.push(`${w} -> ${s.early[0]}`);
          if (CHECKS.includes(w!) || (readers.has(w!) && s.exit?.owner === "none")) r.unlocked.push(`${w}: ${near()}`);
          else if (s.unlocked.length) r.unlocked.push(`${w} -> ${s.unlocked[0]}`);
        }
        if (s.late.length && st.maint === "none") r.late.push(`${w} -> ${s.late[0]}`);
        if (st.owner !== "none" && st.maint === "none" && s.exit && s.exit.maint !== "none") r.late.push(`${w} takes the maintenance window's lock`);
        if ((st.owner === "shared" && s.exit?.owner === "exclusive") || (st.maint === "shared" && s.exit?.maint === "exclusive")) r.upgrade.push(`${w}`);
        const stronger = (x: Mode, y: Mode): Mode => x === "exclusive" || y === "exclusive" ? "exclusive" : x === "shared" || y === "shared" ? "shared" : "none";
        if (s.exit) st = { maint: stronger(st.maint, s.exit.maint), owner: stronger(st.owner, s.exit.owner) };
      }
    }
    /** Reads an expression or a SQL statement up to a word of `stop` that is not inside a mark pair or a `case`. */
    function text(stop: string[]) {
      let depth = 0; let cases = 0;
      for (; i < t.length; i++) {
        const w = at(i)!;
        if (w === "(") depth++; else if (w === ")") depth--;
        else if (w === "case" && t[i].k === "word") cases++;
        else if (cases && w === "end") { cases--; continue; }
        else if (depth === 0 && cases === 0 && stop.includes(w)) return;
        event();
      }
    }
    /** Statements up to one of the words that end the list. */
    function block(ends: string[]) {
      while (i < t.length && !ends.includes(at(i)!)) statement();
    }
    function statement() {
      const w = at(i);
      if (w === ";") { i++; return; }
      if (w === "if") {
        i++; text(["then"]); i++;
        let before = st; const outs: State[] = [];
        block(["elsif", "elseif", "else", "end"]); outs.push(st);
        let last = false;
        while (at(i) === "elsif" || at(i) === "elseif") { st = before; i++; text(["then"]); i++; before = st ?? before; block(["elsif", "elseif", "else", "end"]); outs.push(st); }
        if (at(i) === "else") { last = true; i++; st = before; block(["end"]); outs.push(st); }
        if (!last) outs.push(before);
        i += 3;   // end if ;
        st = outs.reduce(both, null);
        return;
      }
      if (w === "for" || w === "while" || w === "foreach" || w === "loop") {
        if (w !== "loop") { i++; text(["loop"]); }
        i++; const before = st;
        block(["end"]); i += 3;   // end loop ;
        st = w === "loop" ? st ?? before : before;   // a loop with a condition can run no time
        return;
      }
      if (w === "begin") {
        i++; const before = st;
        block(["exception", "end"]);
        if (at(i) === "exception") {
          const outs: State[] = [st];
          i++;
          while (at(i) === "when") { st = before; i++; text(["then"]); i++; block(["when", "end"]); outs.push(st); }
          st = outs.reduce(both, null);
        }
        i += 2;   // end ;
        return;
      }
      if (w === "return" && at(i + 1) !== "query" && at(i + 1) !== "next") { i++; text([";"]); i++; if (st) returns.push(st); st = null; return; }
      if (w === "raise" && at(i + 1) !== "notice" && at(i + 1) !== "warning") { text([";"]); i++; st = null; return; }
      if (w === "case") {   // the statement form, whose end is `end case`
        i++; text(["when"]); const before = st; const outs: State[] = []; let last = false;
        while (at(i) === "when" || at(i) === "else") {
          if (at(i) === "else") { last = true; i++; } else { i++; st = before; text(["then"]); i++; }
          st = before; block(["when", "else", "end"]); outs.push(st);
        }
        if (!last) outs.push(before);
        i += 3; st = outs.reduce(both, null); return;
      }
      text([";"]); i++;
    }
    const body = i; i = 0;
    if (at(body) === "begin") { text(["begin"]); i = body; statement(); } else text([]);   // the declare part runs first; a function in SQL is one text
    returns.push(st);
    return { ...r, exit: returns.reduce(both, null) };
  }

  for (const n of names) summary(n);
  return done;
}

/** The functions that change data: by a statement of their own, by dynamic SQL or by a function that they call. */
export function writers(fns: Fn[]): Set<string> {
  const own = new Set(fns.filter((f) => {
    const all = tokens(f.src); const t = all.map((x) => x.v).join(" ");
    return all.some((x, i) => x.v === "execute" && !dynamicRead(all, i)) || /\binsert into\b|\bdelete from\b|\bmerge into\b|(?<!\b(?:for|key|do) )\bupdate [a-z_]+ (?:as )?(?:[a-z_]+ )?set\b/.test(t);
  }).map((f) => f.name));
  const g = callGraph(fns);
  return new Set(fns.map((f) => f.name).filter((n) => [...reach(g, n)].some((x) => own.has(x))));
}
