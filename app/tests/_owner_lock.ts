// The static half of AC-64 (T-OWNER01-03; ADR-015 point 2): reads the body of each database function and follows each path through
// it. It answers four questions for a path that starts with no lock: does the function take a lock or write a row before it has the
// owner lock (early); does it read who the owner is, look for a stored answer or check the maintenance window there (unlocked: a check
// with no lock, revision v0.38); does it ask for an exclusive mode when it already has the shared mode of the same lock (upgrade);
// and does it take the lock of the maintenance window after the owner lock (late). It keeps each set of locks that a path can have at
// a point, not one state for all paths, so a lock inside a branch counts only on that branch. A called function is read again for
// each set of locks that its caller has.
//
// Limits: it does not follow dynamic SQL. An `execute` counts as a write, except one that gives its answer to a variable or a loop and whose
// text has no word that writes or locks. A trigger is not followed: the statement that fires it is a write, which already needs the
// owner lock. A `case` expression and `and` are read as if each part runs, so a lock in a part that does not run counts as taken: take
// a lock only in a statement of its own.
//
// The reader throws an error when it ends before the last word of a body, or when a block has a wrong end. A statement that it does not
// know gives no error: it is read as one text up to its `;`, and the path goes on after it.

/** One database function: its name, its body and the names of the functions that exist. */
export type Fn = { name: string; src: string; trigger: boolean; service: boolean };
type Mode = "none" | "shared" | "exclusive";
/** The locks that one path has. */
type Locks = { maint: Mode; owner: Mode };
/** The locks of each path that reaches a point, each set once. Empty: every path ended (return, raise). */
type State = readonly Locks[];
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

const NO_LOCK: Locks = { maint: "none", owner: "none" };
const key = (p: Locks) => `${p.maint}/${p.owner}`;
const all = (...states: State[]): State => [...new Map(states.flat().map((p) => [key(p), p])).values()];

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
export function ownerLockReport(fns: Fn[]): Map<string, Report> {
  const bodies = new Map<string, Tok[][]>();
  for (const f of fns) bodies.set(f.name, [...(bodies.get(f.name) ?? []), tokens(f.src)]);
  const done = new Map<string, Summary>();
  const running = new Set<string>();

  /** What `name` does when it is called with the locks `start`. */
  function summary(name: string, start: Locks): Summary {
    const k = `${name} ${key(start)}`;
    const known = done.get(k);
    if (known) return known;
    if (running.has(name)) return { early: [], unlocked: [], upgrade: [], late: [], exit: [start] };   // a recursion adds nothing
    running.add(name);
    const each = bodies.get(name)!.map((t) => walk(name, t, start));
    running.delete(name);
    const s: Summary = { early: each.flatMap((x) => x.early), unlocked: each.flatMap((x) => x.unlocked), upgrade: each.flatMap((x) => x.upgrade),
      late: each.flatMap((x) => x.late), exit: all(...each.map((x) => x.exit)) };
    done.set(k, s);
    return s;
  }

  function walk(self: string, t: Tok[], start: Locks): Summary {
    const r: Report = { early: [], unlocked: [], upgrade: [], late: [] };
    let i = Math.max(0, t.findIndex((x) => x.v === "begin"));   // the first word of the body
    const returns: State[] = [];
    let st: State = [start];
    const at = (n: number) => t[n]?.v;
    const near = () => t.slice(i, i + 8).map((x) => x.v).join(" ");
    const add = (kind: keyof Report, what: string) => { if (!r[kind].includes(what)) r[kind].push(what); };   // a loop body is read more than once
    const need = (what: string) => { if (st.some((p) => p.owner === "none")) add("early", `${what}: ${near()}`); };
    const check = (what: string) => { if (st.some((p) => p.owner === "none")) add("unlocked", `${what}: ${near()}`); };
    const ask = (mode: Mode) => {
      if (mode === "exclusive" && st.some((p) => p.owner === "shared")) add("upgrade", near());
      st = all(st.map((p) => ({ ...p, owner: p.owner === "exclusive" ? "exclusive" : mode })));
    };
    const window = (mode: Mode = "shared") => {
      if (st.some((p) => p.owner !== "none" && p.maint === "none")) add("late", near());
      if (mode === "exclusive" && st.some((p) => p.maint === "shared")) add("upgrade", near());
      st = all(st.map((p) => ({ ...p, maint: p.maint === "exclusive" ? "exclusive" : mode })));
    };

    /** The mode that the call at `i` asks for: true, a value, or no argument. */
    const argMode = (): Mode => {
      const a = at(i + 2);
      return a === ")" || a === "false" ? "shared" : "exclusive";
    };

    /** One word or mark in the text of a statement: what it does to the locks. */
    function event() {
      const w = at(i);
      if (!st.length || t[i].k !== "word") return;
      if (w === "lock" && at(i + 1) === "table") {
        if (at(i + 2) === "maintenance_windows") window(at(i + 4) === "exclusive" ? "exclusive" : "shared"); else need("table lock");
      } else if (/^pg_(try_)?advisory_/.test(w!)) {
        if (self !== "owner_lock") need("advisory lock");
      } else if (w === "for" && (at(i + 1) === "update" || at(i + 1) === "share" || (at(i + 1) === "no" && at(i + 2) === "key") || (at(i + 1) === "key" && at(i + 2) === "share"))) need("row lock");
      else if ((w === "insert" && at(i + 1) === "into") || (w === "delete" && at(i + 1) === "from") || (w === "merge" && at(i + 1) === "into")
        || (w === "update" && !["for", "key", "do"].includes(at(i - 1) ?? "") && t[i + 1]?.k === "word")) need("write");
      else if (w === "execute") { if (!dynamicRead(t, i)) need("dynamic SQL"); }
      else if (ownerTable(t, i)) check("owner row");
      else if (at(i + 1) === "(" && bodies.has(w!)) {
        if (w === "owner_lock") { ask(argMode()); return; }
        if (w === "maintenance_guard") { window(); ask(argMode()); return; }
        // the guard of the way back of the owner: the locks of maintenance_guard, with the mode as its second value
        if (w === "owner_way_back_guard") { window(); let k = i + 2; for (let d = 0; at(k) !== undefined && (d > 0 || at(k) !== ","); k++) { if (at(k) === "(") d++; else if (at(k) === ")") d--; } ask(at(k + 1) === "false" ? "shared" : "exclusive"); return; }
        if (w === self) return;
        if (CHECKS.includes(w!)) check(w!);
        const each = st.map((p) => summary(w!, p));
        for (const kind of ["early", "unlocked", "upgrade", "late"] as const) {
          const first = each.flatMap((x) => x[kind])[0];
          if (first) add(kind, `${w} -> ${first}`);
        }
        st = all(...each.map((x) => x.exit));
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
    const stop = (why: string): never => { throw new Error(`the path reader cannot read ${self}: ${why} at word ${i} of ${t.length}: ${near()}`); };
    /** The end of a block: `end`, its kind, its label, the mark. */
    function close(kind?: "if" | "loop" | "case") {
      if (at(i) !== "end") stop("no end of a block"); i++;
      if (kind) { if (at(i) !== kind) stop(`no end ${kind}`); i++; }
      if (t[i]?.k === "word") i++;
      if (at(i) === ";") i++; else if (i < t.length) stop("no mark after an end");
    }
    /** The blocks and loops around the statement: where `exit` and `continue` go. */
    type Scope = { label?: string; loop: boolean; exits: State[]; next: State[] };
    const scopes: Scope[] = [];
    /** Statements up to one of the words that end the list. */
    function block(ends: string[]) {
      while (i < t.length && !ends.includes(at(i)!)) statement();
    }
    function statement() {
      let label: string | undefined;
      if (at(i) === "<" && at(i + 1) === "<") { label = at(i + 2); i += 5; }   // <<label>>
      const w = at(i);
      if (w === ";") { i++; return; }
      if (w === "exit" || w === "continue") {
        i++; const name = at(i) !== "when" && at(i) !== ";" ? at(i++) : undefined;
        const to = scopes.findLast((x) => (name ? x.label === name : x.loop)) ?? stop(`no block for ${w}`);
        const always = at(i) === ";";
        text([";"]); i++;
        to[w === "exit" ? "exits" : "next"].push(st);
        if (always) st = [];
        return;
      }
      if (w === "if") {
        i++; text(["then"]); i++;
        let before = st; const outs: State[] = [];
        block(["elsif", "elseif", "else", "end"]); outs.push(st);
        let last = false;
        while (at(i) === "elsif" || at(i) === "elseif") { st = before; i++; text(["then"]); i++; before = st; block(["elsif", "elseif", "else", "end"]); outs.push(st); }
        if (at(i) === "else") { last = true; i++; st = before; block(["end"]); outs.push(st); }
        if (!last) outs.push(before);
        close("if");
        st = all(...outs);
        return;
      }
      if (w === "for" || w === "while" || w === "foreach" || w === "loop") {
        const scope: Scope = { label, loop: true, exits: [], next: [] };
        if (w === "for" || w === "foreach") { i++; text(["loop"]); }   // read one time, before the first round
        const from = i; let entry = st; let after: State;
        // the body is read again from the state at its end, until no round starts with other locks
        for (;;) {
          i = from; st = entry; scope.exits = []; scope.next = [];
          if (w === "while") { i++; text(["loop"]); }
          after = w === "loop" ? [] : st;   // a loop with a condition can end before a round; another loop ends only at an exit
          i++; scopes.push(scope); block(["end"]); scopes.pop();
          const next = all(entry, st, ...scope.next);
          if (next.length === entry.length) break;
          entry = next;
        }
        close("loop");
        st = all(after, ...scope.exits);
        return;
      }
      if (w === "declare") text(["begin"]);
      if (at(i) === "begin") {
        i++; const before = st; const scope: Scope = { label, loop: false, exits: [], next: [] };
        scopes.push(scope); block(["exception", "end"]);
        if (at(i) === "exception") {
          const outs: State[] = [st];
          i++;
          while (at(i) === "when") { st = before; i++; text(["then"]); i++; block(["when", "end"]); outs.push(st); }
          st = all(...outs);
        }
        scopes.pop(); close();
        st = all(st, ...scope.exits);
        return;
      }
      if (w === "return" && at(i + 1) !== "query" && at(i + 1) !== "next") { i++; text([";"]); i++; returns.push(st); st = []; return; }
      if (w === "raise" && !["notice", "warning", "info", "log", "debug"].includes(at(i + 1) ?? "")) { text([";"]); i++; st = []; return; }
      if (w === "case") {   // the statement form, whose end is `end case`
        i++; text(["when"]); const before = st; const outs: State[] = []; let last = false;
        while (at(i) === "when" || at(i) === "else") {
          if (at(i) === "else") { last = true; i++; } else { i++; st = before; text(["then"]); i++; }
          st = before; block(["when", "else", "end"]); outs.push(st);
        }
        if (!last) outs.push(before);
        close("case"); st = all(...outs); return;
      }
      text([";"]); i++;
    }
    const body = i; i = 0;
    if (at(body) === "begin") { text(["begin"]); i = body; statement(); if (i < t.length) stop("the reader ended"); } else text([]);   // the declare part runs first; a function in SQL is one text
    returns.push(st);
    return { ...r, exit: all(...returns) };
  }

  return new Map([...bodies.keys()].map((n) => [n, summary(n, NO_LOCK)]));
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
