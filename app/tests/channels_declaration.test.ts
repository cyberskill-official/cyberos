// T-CH01-01 deciding evidence, the declaration part (plan §6 row CH-01; spec §27 REQ-CH-03, REQ-CH-06; ADR-017 points 1, 2 and 4;
// DEC-248 clause 1): channels.ts declares the channels, the credential's states, sources and life, the pairing code's life and the
// channel codes; the schema snapshot equals it. Each function that takes the channel takes it last, with the default session, and
// no other function takes it; each approval function refuses each channel but session as its first act; no function a route
// reaches asks whether the actor holds GOD without the channel; each route that calls an approval function is declared an
// approval route; and only src/db/channel.ts names p_channel in src, so the reader alone sets the channel.
// Security-sensitive (sign-in and access rules): reviewed at high effort.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import {
  ACTOR_GOD_FUNCTIONS, APPROVAL_FUNCTIONS, CHANNEL_CODES, CHANNEL_FUNCTIONS, CHANNEL_RULE_CODES, CHANNELS, CREDENTIAL_SOURCES,
  CREDENTIAL_STATES, FLOW_PARAMETERS, PAIRED_CREDENTIAL_MAX_DAYS, PAIRED_CREDENTIAL_PREFIX, PAIRING_CODE_MINUTES, RULE_COLUMNS_FREE, RULE_RECORDS, RULE_TABLES_OUTSIDE, SESSION_ONLY_GOD_FUNCTIONS, SESSION_SEND_FUNCTIONS, SHARED_OWNER_FUNCTIONS,
  channelRefusal, loggableUrl, takesChannel,
} from "@/domain/channels";
import { GOD_CODES } from "@/domain/god";
import { approvalMark, isApprovalRoute, MODULES, pathMatches } from "@/domain/modules";

const APP = join(__dirname, "..");
const snapshot = readFileSync(join(APP, "supabase/schema.snapshot.sql"), "utf8");
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const srcFiles = walk(join(APP, "src")).filter((f) => /\.(ts|tsx)$/.test(f));

/** Each routine of the snapshot: its name, its signature line and its body after the first $function$. */
const routines = snapshot.split(/^(?=CREATE OR REPLACE FUNCTION public\.)/m)
  .filter((t) => t.startsWith("CREATE OR REPLACE FUNCTION public."))
  .map((t) => {
    const head = /^CREATE OR REPLACE FUNCTION public\.([a-z_0-9]+)\(([^\n]*)\)\n/.exec(t);
    if (!head) throw new Error(`a routine whose head is not read: ${t.slice(0, 80)}`);
    return { fn: head[1], args: head[2], body: t.split("$function$")[1] ?? "" };
  });
const named = new Set(routines.map((r) => r.fn));

/** The argument count of each call of `name(` in a text: commas at depth 0 inside the call's parentheses, plus one. */
function callArities(text: string, name: string): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(new RegExp(`\\b${name}\\s*\\(`, "g"))) {
    let depth = 1, commas = 0, quote = false;
    for (let i = m.index + m[0].length; i < text.length && depth; i++) {
      const c = text[i];
      if (c === "'") quote = !quote;
      else if (!quote && c === "(") depth++;
      else if (!quote && c === ")") depth--;
      else if (!quote && c === "," && depth === 1) commas++;
    }
    out.push(commas + 1);
  }
  return out;
}

/** The functions src calls by name: the first string literal of `.rpc(`, `call(db, `, `rpc(db, ` and `loadView(`, as
 *  god_declaration.test.ts reads them. Each with the file and the exported name that holds the call. */
function srcCalls(): { fn: string; file: string; holder: string | null }[] {
  const out: { fn: string; file: string; holder: string | null }[] = [];
  const re = /(?:\.rpc|\bcall|\brpc|\bloadView)\s*(?:<[^>()]*>)?\s*\(\s*(?:[A-Za-z_.]+\s*,\s*)?["'`]([a-z_0-9]+)["'`]/g;
  for (const file of srcFiles) {
    const s = readFileSync(file, "utf8");
    for (const m of s.matchAll(re)) {
      const before = s.slice(0, m.index);
      const holders = [...before.matchAll(/^export (?:async )?(?:function\s+|const\s+)([A-Za-z0-9_]+)/gm)];
      out.push({ fn: m[1], file: relative(APP, file), holder: holders.at(-1)?.[1] ?? null });
    }
  }
  return out;
}
const routePath = (file: string) => "/" + relative(join(APP, "src/app"), file).split(sep).slice(0, -1).join("/");

describe("channels.ts declares the channels and the credential (ADR-017 points 1 and 2)", () => {
  it("the channels, the prefix, the sources and the states, in the order the state function decides them", () => {
    expect(CHANNELS).toEqual(["session", "paired", "agent"]);
    expect(PAIRED_CREDENTIAL_PREFIX).toBe("cyos_pat_");
    const state = routines.find((r) => r.fn === "paired_credential_state")!.body;
    expect([...state.matchAll(/then '([a-z]+)'|else '([a-z]+)'/g)].map((m) => m[1] ?? m[2])).toEqual([...CREDENTIAL_STATES]);
    const sources = /paired_credentials_source_check CHECK \(\(source = ANY \(ARRAY\[([^\]]+)\]/.exec(snapshot)![1];
    expect([...sources.matchAll(/'([a-z_]+)'::text/g)].map((m) => m[1])).toEqual([...CREDENTIAL_SOURCES]);
    expect(/pairing_authorizations_source_check CHECK \(\(source = ANY \(ARRAY\[([^\]]+)\]/.exec(snapshot)![1]).toBe(sources);
  });
  it("one function decides a credential's validity: is_valid_credential and resolve_paired_credential only read its reason (review M-c)", () => {
    const body = (fn: string) => routines.find((r) => r.fn === fn)!.body.replace(/--.*$/gm, "");
    expect(body("is_valid_credential").replace(/\s+/g, " ").trim()).toBe("select paired_credential_refusal(p_hash) is null");
    const resolve = body("resolve_paired_credential");
    expect(resolve).toContain("paired_credential_refusal(p_hash)");
    for (const predicate of ["paired_credential_state", "is_admitted", "remote_mcp_on", "is_valid_credential"]) {
      expect(resolve, predicate).not.toContain(predicate);
    }
    const refusal = body("paired_credential_refusal");
    for (const predicate of ["paired_credential_state", "is_admitted", "remote_mcp_on"]) expect(refusal, predicate).toContain(predicate);
  });
  it("the credential's life and the pairing code's life equal the schema's checks and expiry functions", () => {
    expect(snapshot).toContain(`expires_at <= (created_at + '${PAIRED_CREDENTIAL_MAX_DAYS} days'::interval)`);
    expect(routines.find((r) => r.fn === "paired_credential_expiry")!.body).toContain(`interval '${PAIRED_CREDENTIAL_MAX_DAYS} days'`);
    const hhmm = `00:${String(PAIRING_CODE_MINUTES).padStart(2, "0")}:00`;
    expect(snapshot).toContain(`expires_at <= (created_at + '${hhmm}'::interval)`);
    expect(routines.find((r) => r.fn === "pairing_code_expiry")!.body).toContain(`interval '${PAIRING_CODE_MINUTES} minutes'`);
  });
  it("each channel code has a sentence and what clears it; each raise of a channel code in the schema is its declared refusal", () => {
    for (const [code, c] of Object.entries(CHANNEL_CODES)) {
      expect(c.sentence, code).toMatch(/^[A-Z].*\.$/);
      expect(c.clears.length, code).toBeGreaterThan(0);
    }
    const raised = [...snapshot.matchAll(/\[channel:([a-z_]+)\] ((?:[^'%]|'')*)'/g)];
    expect(raised.length).toBeGreaterThan(0);
    for (const m of raised) expect(`[channel:${m[1]}] ${m[2].replaceAll("''", "'").replace(/ Detail: .*$/, "")}`, m[0]).toBe(channelRefusal(m[1] as keyof typeof CHANNEL_CODES));
    for (const code of CHANNEL_RULE_CODES) expect(routines.find((r) => r.fn === "god_rule_texts")!.body).toContain(`'channel:${code}'`);
  });
});

describe("no log line holds a flow's parameter (REQ-CH-08)", () => {
  it("loggableUrl removes the value of each flow parameter and keeps the others", () => {
    const query = FLOW_PARAMETERS.map((p, i) => `${p}=secret${i}`).join("&");
    const out = loggableUrl(`http://test.local/connect/cli?${query}&device=laptop`);
    for (let i = 0; i < FLOW_PARAMETERS.length; i++) expect(out).not.toContain(`secret${i}`);
    expect(new URL(out).searchParams.get("device")).toBe("laptop");
    expect(loggableUrl("not an address")).toBe("[unreadable address]");
  });
  it("no console call in src logs a request's address but through loggableUrl", () => {
    const raw = srcFiles.flatMap((f) => readFileSync(f, "utf8").split("\n").map((line, i) => ({ f, i, line })))
      .filter(({ line }) => /console\.(log|error|warn|info|debug)\(/.test(line) && /\.url\b/.test(line) && !/loggableUrl\([^)]*\.url\)/.test(line))
      .map(({ f, i }) => `${relative(APP, f)}:${i + 1}`);
    expect(raw).toEqual([]);
    expect(readFileSync(join(APP, "src/app/api/_lib.ts"), "utf8")).toMatch(/console\.error\(`internal error: \$\{req\.method\} \$\{loggableUrl\(req\.url\)\}`/);
  });
});

describe("only the reader sets the channel (ADR-017 point 4; DEC-248 clause 1)", () => {
  it("each function that takes the channel takes it last, with the default session; no other function takes it", () => {
    const takers = routines.filter((r) => /\bp_channel text\b/.test(r.args));
    const withDefault = takers.filter((r) => r.fn !== "is_current_god");
    for (const r of withDefault) expect(r.args, r.fn).toMatch(/, p_channel text DEFAULT 'session'::text$/);
    expect(new Set(withDefault.map((r) => r.fn))).toEqual(new Set(CHANNEL_FUNCTIONS));
    expect(takers.filter((r) => r.fn === "is_current_god").map((r) => r.args)).toEqual(["p_user uuid, p_channel text"]);
  });
  it("each approval function refuses each channel but session before anything else; S's four with god:session_only", () => {
    const USED_ACT_FUNCTIONS: readonly string[] = ["approve_god_act", "create_direction_token"];
    for (const fn of APPROVAL_FUNCTIONS) {
      const forms = routines.filter((r) => r.fn === fn);
      expect(forms.length, fn).toBeGreaterThan(0);
      const code = (SESSION_ONLY_GOD_FUNCTIONS as readonly string[]).includes(fn) ? "god:session_only" : "channel:approval_needs_session";
      for (const r of forms) {
        // create_direction_token takes the maintenance window's lock and the shared owner lock before all else, because its used act
        // takes more locks (T-OWNER01-03; ADR-015 point 2). The locks read and write nothing.
        const body = fn === "create_direction_token"
          ? r.body.replace(/--.*$/gm, "").replace(/lock table maintenance_windows in row share mode;\s+perform owner_lock\(\);\s+/, "") : r.body;
        const first = /^\s*(?:declare[\s\S]*?)?begin\s+([\s\S]*?end if;)/i.exec(body)?.[1] ?? "";
        // revision v0.30 (R7; spec REQ-GOD-11): approve_god_act and create_direction_token first use the act that the call names,
        // then ask god_set_aside for the code before they raise it. Nothing else comes before.
        if (USED_ACT_FUNCTIONS.includes(fn)) {
          expect(first, fn).toMatch(/^if (?:p_god_act is not null and \()?p_channel is distinct from 'session'/);
          expect(r.body.replace(/--.*$/gm, ""), fn).toMatch(/if (?:p_channel is distinct from 'session' and )?not god_set_aside\('channel:approval_needs_session', '[a-z_]+', [a-z_():]+\) then\s+raise exception 'ERR_FORBIDDEN: \[channel:approval_needs_session\]/);
          continue;
        }
        // S's four ask god_set_aside for god:session_only (revision v0.29; T-GOD03-02); the others ask nothing
        expect(first, fn).toMatch(code === "god:session_only"
          ? /^if p_channel is distinct from 'session' and not god_set_aside\('god:session_only', '[a-z_]+', [a-z_():]+\) then\s+raise exception 'ERR_FORBIDDEN: \[([a-z_:]+)\]/
          : /^if p_channel is distinct from 'session' then\s+raise exception 'ERR_FORBIDDEN: \[([a-z_:]+)\]/);
        expect(/\[([a-z_:]+)\]/.exec(first)![1], fn).toBe(code);
      }
    }
    expect(GOD_CODES.session_only.sentence).toMatch(/signed-in browser session/);
  });
  it("each function of SESSION_SEND_FUNCTIONS refuses each channel but session before anything else (T-NOTE01-01)", () => {
    for (const fn of SESSION_SEND_FUNCTIONS) {
      const forms = routines.filter((r) => r.fn === fn); expect(forms.length, fn).toBe(1);
      expect(/^\s*(?:declare[\s\S]*?)?begin\s+([\s\S]*?end if;)/i.exec(forms[0].body)?.[1] ?? "", fn)
        .toMatch(/^if p_channel is distinct from 'session' then\s+raise exception 'ERR_FORBIDDEN: \[core:note_send_needs_session\]/);
    }
  });
  it("each call of a channel function from a SQL function names the channel; god_run_operation gives it (revision v0.27.1)", () => {
    // ADR-017 point 4: a call from a SQL function names p_channel, by name or as its last argument; only tests and app/scripts
    // may use the default. god_run_operation calls its operation by a built name and gives p_channel itself (checked below).
    const params = new Map(routines.map((r) => [r.fn, r.args.split(",").length]));
    const unnamed: string[] = [];
    for (const r of routines) {
      const code = r.body.replace(/--.*$/gm, "");
      for (const fn of CHANNEL_FUNCTIONS) {
        if (fn === r.fn) continue;
        for (const m of code.matchAll(new RegExp(`\\b${fn}\\s*\\(`, "g"))) {
          let depth = 1, i = m.index + m[0].length;
          for (; i < code.length && depth; i++) depth += code[i] === "(" ? 1 : code[i] === ")" ? -1 : 0;
          const inner = code.slice(m.index + m[0].length, i - 1);
          const arity = callArities(code.slice(m.index), fn)[0];
          if (!/\bp_channel\s*=>/.test(inner) && arity !== params.get(fn)) unnamed.push(`${r.fn} -> ${fn}`);
        }
      }
    }
    expect(unnamed).toEqual([]);
  });
  it("only src/db/channel.ts names p_channel in src, so no caller chooses its channel", () => {
    const code = (f: string) => readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    const naming = srcFiles.filter((f) => code(f).includes("p_channel")).map((f) => relative(APP, f));
    expect(naming).toEqual([join("src", "db", "channel.ts")]);
  });
});

describe("a route never asks about the actor's GOD holding without the channel (ADR-017 point 2; channel:paired_not_god)", () => {
  it("no function a route reaches calls the one-argument is_current_god; the actor checks pass p_channel", () => {
    const calls = new Map(routines.map((r) => [r.fn, new Set<string>()]));
    for (const r of routines) for (const m of r.body.matchAll(/\b([a-z_0-9]+)\s*\(/g)) if (named.has(m[1]) && m[1] !== r.fn) calls.get(r.fn)!.add(m[1]);
    const roots = new Set(srcCalls().map((c) => c.fn).filter((f) => named.has(f)));
    const reach = new Set(roots), stack = [...roots];
    while (stack.length) for (const c of calls.get(stack.pop()!) ?? []) if (!reach.has(c)) { reach.add(c); stack.push(c); }
    expect(reach.size).toBeGreaterThan(roots.size);
    const oneArgument = routines.filter((r) => reach.has(r.fn) && r.fn !== "is_current_god" && callArities(r.body, "is_current_god").includes(1)).map((r) => r.fn);
    expect([...new Set(oneArgument)]).toEqual([]);
    for (const fn of ACTOR_GOD_FUNCTIONS) {
      const body = routines.filter((r) => r.fn === fn).map((r) => r.body).join("\n");
      expect(body, fn).toMatch(/(is_current_god|god_reads_record)\(\s*p_actor\s*,\s*p_channel\s*\)/);
    }
  });
});

describe("each route that calls an approval function is an approval route (REQ-CH-06; ADR-017 point 4)", () => {
  // the send of a note is session-only too, so its route is marked (revision v0.43, DEC-574; T-NOTE01-01)
  const SESSION_FUNCTIONS: readonly string[] = [...APPROVAL_FUNCTIONS, ...SESSION_SEND_FUNCTIONS];
  // every route file of the application: the pairing routes are under /connect, outside /api (T-CH01-02)
  const routeFiles = srcFiles.filter((f) => f.startsWith(join(APP, "src/app")) && f.endsWith(`${sep}route.ts`));
  it("each approval function is called in src by one exported wrapper or by a route", () => {
    const calls = srcCalls().filter((c) => SESSION_FUNCTIONS.includes(c.fn));
    expect(new Set(calls.map((c) => c.fn))).toEqual(new Set(SESSION_FUNCTIONS));
    for (const c of calls) expect(c.holder ?? c.file, `${c.fn} in ${c.file}`).toBeTruthy();
  });
  /** Each exported method handler of a route file with its text, up to the next export. */
  const handlers = (file: string) => {
    const s = readFileSync(file, "utf8");
    const heads = [...s.matchAll(/^export (?:const|async function) (GET|POST|PUT|PATCH|DELETE)\b/gm)];
    return heads.map((h, i) => ({ method: h[1], text: s.slice(h.index, heads[i + 1]?.index ?? s.length) }));
  };
  /** The text of a route file before its first method handler: a helper there is no handler's (review of e10bed65c, L2). */
  const preamble = (file: string) => {
    const s = readFileSync(file, "utf8");
    return s.slice(0, s.search(/^export (?:const|async function) (GET|POST|PUT|PATCH|DELETE)\b/m));
  };
  it("each method handler that names such a wrapper is marked with its method, and each mark names one (revision v0.27.1)", () => {
    const wrappers = new Set(srcCalls().filter((c) => SESSION_FUNCTIONS.includes(c.fn) && c.holder).map((c) => c.holder!));
    const callers = new Set<string>();
    for (const file of routeFiles) {
      // a call of an approval outside every handler would reach no mark: so none is allowed there (review of e10bed65c, L2)
      const pre = preamble(file).replace(/^import\b[^;]*;/gm, "").replace(/^\s*\/\/.*$/gm, "");
      expect([...wrappers].filter((w) => new RegExp(`\\b${w}\\s*\\(`).test(pre)), file).toEqual([]);
      expect(SESSION_FUNCTIONS.filter((fn) => pre.includes(`"${fn}"`)), file).toEqual([]);
      for (const h of handlers(file)) {
        const usesWrapper = [...wrappers].some((w) => new RegExp(`\\b${w}\\s*\\(`).test(h.text));
        const callsDirect = SESSION_FUNCTIONS.some((fn) => h.text.includes(`"${fn}"`));
        if (usesWrapper || callsDirect) callers.add(`${h.method} ${routePath(file)}`);
      }
    }
    for (const c of callers) expect(isApprovalRoute(...(c.split(" ") as [string, string])), c).toBe(true);
    const marked = MODULES.flatMap((m) => m.approvals ?? []);
    // the routes that serve only the act of S of a shared function (T-CH01-07) call no approval function; channels.ts names them
    const shared = Object.values(SHARED_OWNER_FUNCTIONS).flatMap((f): readonly string[] => f.ownerRoutes);
    expect(shared.filter((r) => callers.has(r))).toEqual([]);
    expect(new Set(marked)).toEqual(new Set([...callers, ...shared]));
    expect(marked.length).toBe(new Set(marked).size);
  });
  it("a shared function: exactly its declared routes send the act of S, and the function refuses that act (T-CH01-07; REQ-CH-06)", () => {
    // the act of S in a route's text: the organization's key, or the cause of S's removal of a member's key (owner_act_of_shared)
    const ownerAct = /ownerKind: "organization"|cause: "removed_by_s"/;
    const sends = routeFiles.flatMap((file) => handlers(file).filter((h) => ownerAct.test(h.text)).map((h) => `${h.method} ${routePath(file)}`));
    expect(new Set(sends)).toEqual(new Set(Object.values(SHARED_OWNER_FUNCTIONS).flatMap((f): readonly string[] => f.ownerRoutes)));
    for (const fn of Object.keys(SHARED_OWNER_FUNCTIONS)) {
      const forms = routines.filter((r) => r.fn === fn);
      expect(forms.length, fn).toBe(1);
      // the window's check, then the refusal, then the replay: a credential never gets the first answer of a request made in the browser
      expect(forms[0].body.replace(/--.*$/gm, ""), fn).toMatch(new RegExp("begin\\s+perform maintenance_guard\\(\\);\\s+if p_channel is distinct from 'session' and owner_act_of_shared\\('" + fn
        + "', p_actor, jsonb_build_object\\([^\\n]*\\)\\) then\\s+raise exception 'ERR_FORBIDDEN: \\[channel:approval_needs_session\\][\\s\\S]*?end if;\\s+v_resp := replay\\("));
      expect(routines.find((r) => r.fn === "owner_act_of_shared")!.body, fn).toContain(`when '${fn}' then`);
    }
  });
  it("a mark names a method its route file exports; every other method of that file is a read, which a credential still uses", () => {
    const marked = MODULES.flatMap((m) => m.approvals ?? []).map(approvalMark);
    for (const { method, pattern } of marked) {
      const file = routeFiles.find((f) => routePath(f) === pattern);
      expect(file, pattern).toBeDefined();
      const methods = handlers(file!).map((h) => h.method);
      expect(methods, pattern).toContain(method);
      const others = methods.filter((x) => !marked.some((k) => k.pattern === pattern && k.method === x));
      expect(others.every((x) => x === "GET"), `${pattern}: ${others}`).toBe(true);
      for (const x of others) expect(isApprovalRoute(x, pattern), `${x} ${pattern}`).toBe(false);
    }
    // the two shared paths (ADR-017 point 4; DEC-449): the write is marked, the read is not (AC-CH-01)
    expect(isApprovalRoute("POST", "/api/v1/projects")).toBe(true);
    expect(isApprovalRoute("GET", "/api/v1/projects")).toBe(false);
    expect(isApprovalRoute("POST", `/api/v1/projects/${"0".repeat(8)}/evidence-reviewer`)).toBe(true);
    expect(isApprovalRoute("GET", `/api/v1/projects/${"0".repeat(8)}/evidence-reviewer`)).toBe(false);
  });
  it("each call in src of a function that takes the channel goes through the transition client (revision v0.27.1)", () => {
    // the transition client is the one client that adds the reader's channel (src/db/channel.ts). A call is accepted when its
    // client is `transitionClient()`, a name the same file sets from it, or the parameter of an exported function whose every
    // caller passes such a client at that place. loadView calls through the transition client itself.
    const text = new Map(srcFiles.map((f) => [f, readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "")]));
    const loadView = text.get(join(APP, "src/ui/load.ts"))!;
    expect(/export async function loadView[\s\S]*?transitionClient\(\)\.rpc\(fn,/.test(loadView)).toBe(true);
    const holderAt = (s: string, i: number) => [...s.slice(0, i).matchAll(/^export (?:async )?(?:function\s+|const\s+)([A-Za-z0-9_]+)/gm)].at(-1)?.[1] ?? null;
    const argsAt = (s: string, i: number) => {   // the top-level arguments of the call whose "(" ends before i
      const out: string[] = []; let depth = 1, cur = "", j = i;
      for (; j < s.length && depth; j++) {
        const c = s[j];
        if ("([{".includes(c)) depth++;
        if (")]}".includes(c)) depth--;
        if (depth === 1 && c === ",") { out.push(cur.trim()); cur = ""; } else if (depth) cur += c;
      }
      out.push(cur.trim());
      return out;
    };
    const fromTransition = (s: string, a: string) => a === "transitionClient()" || (/^[A-Za-z_]\w*$/.test(a) && new RegExp(`\\b${a}\\s*=\\s*transitionClient\\(\\)`).test(s));
    /** The place of a parameter in an exported function's signature, or -1. */
    const paramAt = (s: string, holder: string, name: string) => {
      const h = new RegExp(`^export (?:async )?(?:function\\s+${holder}\\s*(?:<[^>]*>)?\\(|const\\s+${holder}\\s*=\\s*(?:async\\s*)?\\()`, "m").exec(s);
      if (!h) return -1;
      return argsAt(s, h.index + h[0].length).map((p) => p.split(/[:=?]/)[0].trim()).indexOf(name);
    };
    const bad: string[] = [];
    const work: { holder: string; at: number }[] = [];
    const callRe = /(\.rpc|\bcall|\brpc)\s*(?:<[^>()]*>)?\s*\(\s*(?:([A-Za-z_.]+)\s*,\s*)?["'`]([a-z_0-9]+)["'`]/g;
    for (const [f, s] of text) {
      for (const m of s.matchAll(callRe)) {
        if (!takesChannel(m[3])) continue;
        const client = m[1] === ".rpc" ? /([\w.]+(?:\(\))?)\s*$/.exec(s.slice(0, m.index))?.[1] ?? "" : m[2] ?? "";
        if (fromTransition(s, client)) continue;
        const holder = holderAt(s, m.index);
        const at = holder ? paramAt(s, holder, client) : -1;
        if (holder && at >= 0) work.push({ holder, at }); else bad.push(`${relative(APP, f)}: ${m[3]} through ${client || "?"}`);
      }
    }
    const NOT_YET_CALLED: string[] = [];   // approvePairing has its route since T-CH01-02 (/connect/authorize)
    const seen = new Set<string>();
    while (work.length) {
      const { holder, at } = work.pop()!;
      if (seen.has(`${holder}#${at}`)) continue;
      seen.add(`${holder}#${at}`);
      let callers = 0;
      for (const [f, s] of text) {
        for (const m of s.matchAll(new RegExp(`(?<![\\w.])${holder}\\s*\\(`, "g"))) {
          const line = s.slice(s.lastIndexOf("\n", m.index) + 1, m.index);
          if (/(?:function|const)\s*$/.test(line)) continue;   // the definition
          callers++;
          const a = argsAt(s, m.index + m[0].length)[at] ?? "";
          if (fromTransition(s, a)) continue;
          const outer = holderAt(s, m.index), outerAt = outer && outer !== holder ? paramAt(s, outer, a) : -1;
          if (outer && outerAt >= 0) work.push({ holder: outer, at: outerAt }); else bad.push(`${relative(APP, f)}: ${holder} through ${a || "?"}`);
        }
      }
      // A wrapper with no caller passes no client. approvePairing waits for its route (T-CH01-02). Such a wrapper must not be
      // named anywhere in src but at its definition, so a call that this reader misses cannot hide here.
      if (NOT_YET_CALLED.includes(holder)) {
        expect(callers, holder).toBe(0);
        expect([...text.values()].reduce((n, s) => n + (s.match(new RegExp(`\\b${holder}\\b`, "g"))?.length ?? 0), 0), holder).toBe(1);
      } else expect(callers, holder).toBeGreaterThan(0);
    }
    expect(bad).toEqual([]);
    // the transition client is the one service-role client and adds the channel; only src/db/server.ts makes a client
    const server = text.get(join(APP, "src/db/server.ts"))!;
    expect(server).toMatch(/export function transitionClient\(\): SupabaseClient \{\s*return withChannel\(createClient\(supabaseUrl\(\), serviceRoleKey\(\)/);
    expect([...server.matchAll(/\bcreateClient\s*\(/g)].length).toBe(1);
    const others = [...server.matchAll(/\bcreateServerClient\s*\(([^,]*),([^,]*),/g)];
    expect(others.length).toBeGreaterThan(0);
    for (const o of others) expect(o[2].trim()).toBe("supabaseAnonKey()");   // a session client: the database's own grants apply
    expect([...text].filter(([, s]) => /\bcreate(?:Server|Browser)?Client\s*\(/.test(s)).map(([f]) => relative(APP, f))).toEqual([join("src", "db", "server.ts")]);
  });
});

describe("the GOD act runner, the proposal and the channel (REQ-CH-06; ADR-017 point 4; revision v0.27.1)", () => {
  const arrays = (fn: string) => [...routines.find((r) => r.fn === fn)!.body.matchAll(/op\.fn = any\(array\[([^\]]+)\]\)/g)]
    .map((m) => [...m[1].matchAll(/'([a-z_0-9]+)'/g)].map((x) => x[1]));
  const approvalsOnly = APPROVAL_FUNCTIONS.filter((f) => !(SESSION_ONLY_GOD_FUNCTIONS as readonly string[]).includes(f));
  it("god_run_operation's session-only list is channels.ts's; it gives the channel itself and raises no channel code", () => {
    const body = routines.find((r) => r.fn === "god_run_operation")!.body.replace(/--.*$/gm, "");
    expect(arrays("god_run_operation")).toEqual([[...SESSION_ONLY_GOD_FUNCTIONS]]);
    expect(body).toContain("(a.args - 'p_channel')");
    expect(body.replace(/\s+/g, " ")).toMatch(/jsonb_build_object\('p_channel', case when op\.fn = any\(array\[[^\]]+\]\) then 'agent' when array_position\(a\.rule_codes, 'channel:approval_needs_session'\) is not null then 'session' else 'agent' end\)/);
    expect(body).not.toMatch(/\[channel:|\[god:session_only\]/);
  });
  it("propose_god_act's two lists are channels.ts's: S's session-only functions, then the other approval functions", () => {
    expect(arrays("propose_god_act")).toEqual([[...SESSION_ONLY_GOD_FUNCTIONS], approvalsOnly]);
    const body = routines.find((r) => r.fn === "propose_god_act")!.body.replace(/--.*$/gm, "");
    // a session-only function only when the act names god:session_only (revision v0.29; T-GOD03-02)
    expect(body).toMatch(/array_position\(v_codes, 'god:session_only'\) is null then\s+raise exception 'ERR_UNPROCESSABLE: \[core:input_shape\]/);
    expect(body).toMatch(/array_position\(v_codes, 'channel:approval_needs_session'\) is null then\s+raise exception 'ERR_UNPROCESSABLE: \[core:input_shape\]/);
    // the act of S of a shared function too (T-CH01-07)
    // the effect of the act too (revision v0.47, T-V047-01). The function that says if an act is stale asks again at the approval
    expect(body).toMatch(/array_position\(v_codes, 'channel:approval_needs_session'\) is null and god_act_has_rule_effect\(p_operation, p_subject_kind, p_subject_id, v_args, p_actor\) then/);
    expect(routines.find((r) => r.fn === "god_act_stale_reason")!.body).toMatch(/array_position\(a\.rule_codes, 'channel:approval_needs_session'\) is null and god_act_has_rule_effect\(a\.operation, a\.subject_kind, a\.subject_id, a\.args, a\.holder\)\)/);
    expect(body).toMatch(/\]\)\s+or owner_act_of_shared\(op\.fn, p_actor, v_args\)\)\s+and array_position\(v_codes, 'channel:approval_needs_session'\) is null then/);
  });
});

describe("the records that hold the result of an act of the rule (REQ-CH-06, revision v0.47; T-V047-01)", () => {
  /** The tables that a function writes, itself and through the functions that it calls. */
  const written = (fn: string, seen = new Set<string>()): Set<string> => {
    const out = new Set<string>();
    if (seen.has(fn)) return out;
    seen.add(fn);
    for (const r of routines.filter((x) => x.fn === fn)) {
      const body = r.body.replace(/--.*$/gm, "");
      for (const m of body.matchAll(/\b(?:insert into|delete from|update)\s+(?:public\.)?([a-z_]+)\b(?!\s*of\b)/g)) if (m[1] !== "of" && tables.has(m[1])) out.add(m[1]);
      for (const m of body.matchAll(/\b([a-z_0-9]+)\s*\(/g)) if (named.has(m[1])) for (const t of written(m[1], seen)) out.add(t);
    }
    return out;
  };
  const tables = new Set([...snapshot.matchAll(/^CREATE TABLE public\.([a-z_]+) \(/gm)].map((m) => m[1]));
  it("each table that a session-only function or a shared function writes is in one of the two lists, and no list names another", () => {
    const wrote = new Set([...APPROVAL_FUNCTIONS, ...Object.keys(SHARED_OWNER_FUNCTIONS)].flatMap((fn) => [...written(fn)]));
    expect(wrote.size).toBeGreaterThan(20);
    const listed = [...Object.keys(RULE_RECORDS), ...Object.keys(RULE_TABLES_OUTSIDE)];
    expect(new Set(listed).size).toBe(listed.length);
    expect([...wrote].filter((t) => !listed.includes(t)).sort()).toEqual([]);
    expect(listed.filter((t) => !tables.has(t))).toEqual([]);
  });
  it("each column of those records is in one list: it has the effect, only its clear has it, or it is free (review of 850fd2fdb, H-1, M-1)", () => {
    const columns = (t: string) => [...new RegExp(`^CREATE TABLE public\\.${t} \\(\\n([\\s\\S]*?)\\n\\);`, "m").exec(snapshot)![1].matchAll(/^ {2}([a-z_0-9]+) /gm)].map((m) => m[1]).filter((c) => c !== "id");
    expect(Object.keys(RULE_COLUMNS_FREE)).toEqual(Object.keys(RULE_RECORDS));
    // id is a column of a record and is in no list: the database gives a change of it the effect for each kind
    expect(Object.values(RULE_RECORDS).flatMap((r) => [...r.fields, ...(r.cleared ?? [])]).concat(Object.values(RULE_COLUMNS_FREE).flat())).not.toContain("id");
    expect(routines.find((r) => r.fn === "god_record_has_rule_effect")!.body).toMatch(/if not found then return false; end if;\s+(--.*\s+)?if p_fields \? 'id' then return true; end if;/);
    for (const [t, r] of Object.entries(RULE_RECORDS)) expect([...r.fields, ...(r.cleared ?? []), ...RULE_COLUMNS_FREE[t]].sort(), t).toEqual(columns(t).sort());
  });
});

describe("no device route and no job route reaches a function that takes the channel (review L4)", () => {
  // The tracer starts at a route file and reads src as text (review M-a; review M1 of 23ef95cef).
  //
  // It follows each name that the reached text uses: a top-level function, class, const, type or destructuring of the same
  // file, and a name the file imports. It reads named, default, namespace, bare and dynamic imports, and `export {..} from`,
  // `export * from` and `export { a as b }`. When it reaches a whole file, it also follows that file's re-exports. When it
  // reaches any part of a file, it also takes the file's top-level code. When it cannot find the text of a name, it takes the
  // whole file. It removes comments, but never the contents of a string.
  //
  // A call is `.rpc(`, `rpc(`, `call(` or `loadView(`, with any type arguments. Its first or second argument names the
  // function: a string, or a const that holds a string in the same file or in a file it imports.
  //
  // Thus it can reach too much. It reaches too little only in these cases, which src does not use: a function name made at
  // run time, a call through another name (`const r = db.rpc; r("x")`), and code outside src and tests/fixtures (a package,
  // app/installer). The canaries below plant one case of each hole that review found.
  type Chunk = { names: string[]; text: string };   // names [] for top-level code that declares no name
  type Binding = { local: string; file: string; imported: string };   // imported: a name, "default", "*" or "" (a bare import)
  const FIXTURE = join(APP, "tests/fixtures/channel_tracer");
  const tracedFiles = [...srcFiles, ...walk(FIXTURE).filter((f) => /\.(ts|tsx)$/.test(f))];
  const resolveSpec = (from: string, spec: string): string | null => {
    const base = spec.startsWith("@/") ? join(APP, "src", spec.slice(2)) : spec.startsWith(".") ? join(from, "..", spec) : null;
    if (!base) return null;
    return [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")].find((f) => tracedFiles.includes(f)) ?? null;
  };
  /** The text without its comments. The contents of each string stay as they are. */
  const stripComments = (t: string): string => {
    let out = "", quote = "";
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (quote) {
        out += c;
        if (c === "\\") { out += t[++i] ?? ""; continue; }
        if (c === quote || (c === "\n" && quote !== "`")) quote = "";
        continue;
      }
      if (c === "/" && t[i + 1] === "/") { while (i < t.length && t[i] !== "\n") i++; out += "\n"; continue; }
      if (c === "/" && t[i + 1] === "*") { const e = t.indexOf("*/", i + 2); i = e < 0 ? t.length : e + 1; out += " "; continue; }
      if (c === '"' || c === "'" || c === "`") quote = c;
      out += c;
    }
    return out;
  };
  /** The arguments of the call whose `(` is at `open`, split at the commas of depth 0, each trimmed. */
  const callArgs = (t: string, open: number): string[] => {
    const args: string[] = [];
    let depth = 0, quote = "", cur = "";
    for (let i = open + 1; i < t.length && i < open + 5000; i++) {
      const c = t[i];
      if (quote) { cur += c; if (c === "\\") cur += t[++i] ?? ""; else if (c === quote) quote = ""; continue; }
      if (c === '"' || c === "'" || c === "`") quote = c;
      else if ("([{".includes(c)) depth++;
      else if (")]}".includes(c)) { if (depth === 0) { args.push(cur.trim()); return args; } depth--; }
      else if (c === "," && depth === 0) { args.push(cur.trim()); cur = ""; continue; }
      cur += c;
    }
    return args;
  };
  /** The names a top-level `const`, `let` or `var` statement declares after its first: `a = 1, b = 2` gives b. */
  const laterDeclarators = (t: string): string[] => {
    const out: string[] = [];
    let depth = 0, quote = "";
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (quote) { if (c === "\\") i++; else if (c === quote) quote = ""; continue; }
      if (c === '"' || c === "'" || c === "`") quote = c;
      else if ("([{".includes(c)) depth++;
      else if (")]}".includes(c)) depth--;
      else if (c === ";" && depth === 0) break;
      else if (c === "," && depth === 0) {
        const m = /^\s*([A-Za-z_$][\w$]*)\s*(?::[^=,;]*)?=(?![=>])/.exec(t.slice(i + 1));
        if (m) out.push(m[1]);
      }
    }
    return out;
  };
  type Parsed = { text: string; chunks: Chunk[]; bindings: Binding[]; reexports: Binding[]; starFrom: string[]; dynamic: string[];
    consts: Map<string, string> };
  const fileCache = new Map<string, Parsed>();
  const DECL = /^(?:export\s+)?(?:default\s+)?(?:declare\s+)?(?:async\s+)?(?:function\*?\s+|const\s+|let\s+|var\s+|class\s+|enum\s+|type\s+|interface\s+)([A-Za-z_$][\w$]*)/;
  const DESTRUCTURE = /^(?:export\s+)?(?:const|let|var)\s*([{[][^=]*)=/;
  const parse = (file: string): Parsed => {
    const hit = fileCache.get(file);
    if (hit) return hit;
    const text = stripComments(readFileSync(file, "utf8"));
    // Top-level chunks. A chunk starts at line 1 and at each line that starts in column 0 with a declaration, an export, an
    // import or other code; it runs to the next such line. A line that starts with a closing bracket stays in its chunk.
    const chunks: Chunk[] = [];
    let cur: Chunk = { names: [], text: "" };
    chunks.push(cur);
    let defaultName = "";
    for (const line of text.split("\n")) {
      if (/^[^\s)\]}]/.test(line)) {
        const m = DECL.exec(line);
        const d = DESTRUCTURE.exec(line);
        const def = /^export\s+default\b/.test(line);
        const names = m ? [m[1]] : d ? [...d[1].matchAll(/([A-Za-z_$][\w$]*)\b(?!\s*:)/g)].map((x) => x[1]) : def ? ["default"] : [];
        if (def && m) defaultName = m[1];   // `export default function f`: f is also the default
        cur = { names, text: "" };
        chunks.push(cur);
      }
      cur.text += line + "\n";
    }
    for (const c of chunks) if (/^(?:export\s+)?(?:const|let|var)\b/.test(c.text)) c.names.push(...laterDeclarators(c.text));
    if (defaultName) for (const c of chunks) if (c.names.includes(defaultName)) c.names.push("default");
    const names = (list: string) => list.split(",").map((n) => n.trim().replace(/^type\s+/, "")).filter(Boolean)
      .map((n) => { const [a, b] = n.split(/\s+as\s+/); return { imported: a.trim(), local: (b ?? a).trim() }; });
    const bindings: Binding[] = [];
    for (const m of text.matchAll(/^import\s+(?:type\s+)?([^"';]*?)\s+from\s+["']([^"']+)["'];?/gm)) {
      const target = resolveSpec(file, m[2]);
      if (!target) continue;
      const clause = m[1].trim();
      const braces = /\{([^}]*)\}/.exec(clause);
      if (braces) for (const n of names(braces[1])) bindings.push({ local: n.local, file: target, imported: n.imported });
      const ns = /\*\s+as\s+([A-Za-z_$][\w$]*)/.exec(clause);
      if (ns) bindings.push({ local: ns[1], file: target, imported: "*" });
      const def = /^([A-Za-z_$][\w$]*)\s*(?:,|$)/.exec(clause);
      if (def) bindings.push({ local: def[1], file: target, imported: "default" });
    }
    for (const m of text.matchAll(/^import\s+["']([^"']+)["'];?/gm)) {
      const target = resolveSpec(file, m[1]);
      if (target) bindings.push({ local: "", file: target, imported: "" });
    }
    const reexports: Binding[] = [];
    const starFrom: string[] = [];
    for (const m of text.matchAll(/^export\s+(?:type\s+)?\{([^}]*)\}\s+from\s+["']([^"']+)["'];?/gm)) {
      // a name re-exported from outside src (a package or app/installer) has file "": it holds no call of src
      const target = resolveSpec(file, m[2]) ?? "";
      for (const n of names(m[1])) reexports.push({ local: n.local, file: target, imported: n.imported });
    }
    for (const m of text.matchAll(/^export\s+\*\s+(?:as\s+([A-Za-z_$][\w$]*)\s+)?from\s+["']([^"']+)["'];?/gm)) {
      const target = resolveSpec(file, m[2]);
      if (!target) continue;
      if (m[1]) reexports.push({ local: m[1], file: target, imported: "*" }); else starFrom.push(target);
    }
    // `export { a, b as c };` without from: the local name a is exported as c
    for (const m of text.matchAll(/^export\s+\{([^}]*)\};?$/gm)) for (const n of names(m[1])) {
      if (n.local !== n.imported) reexports.push({ local: n.local, file, imported: n.imported });
    }
    const dynamic = [...text.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)].map((m) => resolveSpec(file, m[1])).filter((f): f is string => !!f);
    const consts = new Map([...text.matchAll(/\bconst\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*["'`]([a-z_0-9]+)["'`]/g)].map((m) => [m[1], m[2]] as const));
    const parsed = { text, chunks, bindings, reexports, starFrom, dynamic, consts };
    fileCache.set(file, parsed);
    return parsed;
  };
  const uses = (text: string, name: string) => new RegExp(`(?<![\\w$.])${name.replace(/\$/g, "\\$")}(?![\\w$])`).test(text);
  /** The string a const holds: in this file, else through the import of the name, else through a re-export. */
  const constValue = (file: string, name: string, depth = 0): string | null => {
    const f = parse(file);
    if (f.consts.has(name)) return f.consts.get(name)!;
    if (depth > 5) return null;
    const via = f.bindings.find((b) => b.local === name && b.imported && b.imported !== "*")
      ?? f.reexports.find((r) => r.local === name && r.file !== "" && r.imported !== "*");
    if (via) return constValue(via.file, via.imported, depth + 1);
    for (const star of f.starFrom) { const v = constValue(star, name, depth + 1); if (v) return v; }
    return null;
  };
  /** The database functions the calls in a text of `file` name. */
  const rpcIn = (file: string, text: string): string[] => {
    const out: string[] = [];
    for (const m of text.matchAll(/(?:\.rpc|\bcall|\brpc|\bloadView)\s*/g)) {
      let i = m.index + m[0].length;
      if (text[i] === "<") {   // type arguments, nested to any depth; the `>` of an arrow `=>` does not close them
        let depth = 0;
        for (; i < text.length; i++) {
          if (text[i] === "<") depth++;
          else if (text[i] === ">" && text[i - 1] !== "=" && --depth === 0) { i++; break; }
        }
        while (/\s/.test(text[i] ?? "")) i++;
      }
      if (text[i] !== "(") continue;
      for (const a of callArgs(text, i).slice(0, 2)) {
        const lit = /^["'`]([a-z_0-9]+)["'`]$/.exec(a);
        const held = /^[A-Za-z_$][\w$]*$/.test(a) ? constValue(file, a) : null;
        if (lit) out.push(lit[1]); else if (held) out.push(held);
      }
    }
    return out;
  };
  /** The texts that hold an exported `name` of `file`: its chunks, through re-exports, else the whole file. */
  const exported = (file: string, name: string, depth = 0): { file: string; text: string }[] => {
    const f = parse(file);
    if (name === "*" || depth > 20) return [{ file, text: f.text }];
    const own = f.chunks.filter((c) => c.names.includes(name));
    if (own.length) return own.map((c) => ({ file, text: c.text }));
    const re = f.reexports.find((r) => r.local === name);
    if (re) return re.file === "" ? [] : exported(re.file, re.imported, depth + 1);
    for (const star of f.starFrom) {
      const found = exported(star, name, depth + 1);
      if (found.length && !(found.length === 1 && found[0].text === parse(star).text)) return found;
    }
    return [{ file, text: f.text }];
  };
  /** The database functions a route file calls, through every name its reached text uses, as far as the traced files go. */
  const reachedFrom = (routeFile: string): Set<string> => {
    const fns = new Set<string>();
    const seen = new Set<string>();
    const stack: { file: string; text: string }[] = [];
    const push = (file: string, text: string) => {
      const key = `${file}\u0000${text}`;   // the whole text: two chunks never share a key (review M1 (e))
      if (seen.has(key)) return;
      seen.add(key);
      stack.push({ file, text });
    };
    push(routeFile, parse(routeFile).text);
    while (stack.length) {
      const { file, text } = stack.pop()!;
      const f = parse(file);
      const body = text.replace(/^import\b[^;]*;/gm, "");
      for (const fn of rpcIn(file, body)) fns.add(fn);
      // the file's top-level code runs when the file loads
      for (const c of f.chunks) if (c.names.length === 0) push(file, c.text);
      for (const c of f.chunks) if (c.names.some((n) => uses(body, n))) push(file, c.text);
      // a whole file: also each file it re-exports (review M1 (b))
      if (text === f.text) {
        for (const r of f.reexports) if (r.file !== "" && r.file !== file) for (const t of exported(r.file, r.imported)) push(t.file, t.text);
        for (const star of f.starFrom) push(star, parse(star).text);
      }
      for (const b of f.bindings) {
        if (b.imported === "") { for (const c of parse(b.file).chunks) if (c.names.length === 0) push(b.file, c.text); continue; }
        if (!uses(body, b.local)) continue;
        if (b.imported === "*") {
          const members = [...body.matchAll(new RegExp(`(?<![\\w$.])${b.local}\\.([A-Za-z_$][\\w$]*)`, "g"))].map((m) => m[1]);
          const whole = new RegExp(`(?<![\\w$.])${b.local}(?![\\w$]|\\.[A-Za-z_$])`).test(body);   // the namespace itself is used
          if (whole || !members.length) push(b.file, parse(b.file).text);
          for (const n of members) for (const t of exported(b.file, n)) push(t.file, t.text);
        } else for (const t of exported(b.file, b.imported)) push(t.file, t.text);
      }
      for (const d of f.dynamic) if (body.includes("import(")) push(d, parse(d).text);
    }
    return fns;
  };
  const sqlCalls = new Map(routines.map((r) => [r.fn, new Set<string>()]));
  for (const r of routines) for (const m of r.body.replace(/--.*$/gm, "").matchAll(/\b([a-z_0-9]+)\s*\(/g)) if (named.has(m[1]) && m[1] !== r.fn) sqlCalls.get(r.fn)!.add(m[1]);
  /** The database functions a route reaches: through src, then through the named calls of the schema. */
  const closure = (routeFile: string) => {
    const reach = new Set([...reachedFrom(routeFile)].filter((f) => named.has(f)));
    const stack = [...reach];
    while (stack.length) for (const c of sqlCalls.get(stack.pop()!) ?? []) if (!reach.has(c)) { reach.add(c); stack.push(c); }
    return reach;
  };
  it("canary: the connector claim route reaches the reader's sign-in and the module switch (review M-a)", () => {
    const reach = closure(join(APP, "src/app/api/v1/connector/claim/route.ts"));
    expect(reach.has("resolve_paired_credential"), "resolve_paired_credential").toBe(true);
    expect(reach.has("module_state"), "module_state").toBe(true);
  });
  it.each([
    ["(a) a nested type argument, and a first argument that is not a plain name", ["planted_nested_generic", "planted_first_argument"]],
    ["(b) a barrel's `export * from` and `export { a as b } from`", ["planted_barrel_star", "planted_barrel_named"]],
    ["(c) top-level code, a top-level destructuring and a second declarator",
      ["planted_top_level", "planted_destructuring", "planted_second_declarator"]],
    ["(d) two slashes inside a string", ["planted_after_string_slashes"]],
    ["(e) two statements with the same length and the same first 120 characters", ["planted_same_prefix_a", "planted_same_prefix_b"]],
    ["(f) a function name held in a const of the same file or of an imported file", ["planted_local_const", "planted_imported_const"]],
  ])("canary %s: the tracer finds the planted calls (review M1 of 23ef95cef)", (_hole, planted) => {
    const reached = reachedFrom(join(FIXTURE, "route.ts"));
    for (const fn of planted) expect(reached.has(fn), fn).toBe(true);
  });
  it("the device and job routes call no channel function, in src or through the database's named calls", () => {
    const lib = readFileSync(join(APP, "src/app/api/_lib.ts"), "utf8");
    const device = [...(/device: \[([^\]]*)\]/.exec(lib)![1].matchAll(/"([^"]+)"/g))].map((m) => m[1]);
    const patterns = [...device, ...MODULES.flatMap((m) => m.jobs)];
    const routeFiles = srcFiles.filter((f) => f.startsWith(join(APP, "src/app/api")) && f.endsWith(`${sep}route.ts`))
      .filter((f) => patterns.some((pt) => pathMatches(pt, routePath(f))));
    expect(routeFiles.length).toBeGreaterThanOrEqual(patterns.length);
    const found: string[] = [];
    for (const file of routeFiles) {
      const reach = closure(file);
      for (const fn of CHANNEL_FUNCTIONS) if (reach.has(fn)) found.push(`${routePath(file)} -> ${fn}`);
    }
    expect(found).toEqual([]);
  });
});
