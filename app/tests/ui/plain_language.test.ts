// T-PILOT01-09 (AC-55, REQ-UI-02): no screen shows a rule or record identifier of the SDD process outside an expandable detail,
// and each refusal says in one sentence what happened and what to do, its code only in the detail. Two scans:
// 1. the text the app writes — JSX text, string and template literals of the screen modules (pages, their action components,
//    src/ui) — read through the TypeScript parser, skipping anything in the body of a <details> (a <summary> is on screen, so it
//    counts), comments, module specifiers and type positions. User content (a package's own criterion ids such as "AC-1") comes
//    from the database at run time, never from these literals, so it cannot trip this scan.
// 2. the rendered markup of the main pages against the PGlite-backed harness, for the text the database writes (readiness and
//    acceptance blockers, finding numbers, overrides); its fixture's own ids ("K1", "W1") do not look like rule ids.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { createElement, type ReactElement } from "react";
import ts from "typescript";
import { boot, as, state, serverMock } from "../api/_harness";
import { U } from "../db";
import { ADMISSION_END_REFUSALS, admissionEndMessage, type AdmissionEndRefusal } from "@/domain/membership";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import { refusalSentence, refusalDetail, refusal, Plain, plain } from "@/ui/refusal";
import { TEAM_CODES, teamClears } from "@/domain/team";
import { GOD_CODES, type GodCode } from "@/domain/god";
import { requireKind } from "@/domain/exports";
import ProjectPage from "@/app/projects/[projectId]/page";
import PackagePage from "@/app/projects/[projectId]/packages/[packageId]/page";
import RevisionPage from "@/app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/page";
import DeliveryPage from "@/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/page";
import AdminPage from "@/app/admin/page";
import { overrideByAct } from "../god-override-step";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const SRC = fileURLToPath(new URL("../../src", import.meta.url));
/** C-nn, DEC-nnn, AC-nn, REQ-…, U-nn, D-nnn, F-nnn and the other record prefixes of the SDD process. */
const RULE_ID = /\b(?:C|DEC|AC|U|D|F|J|T|PRG|ADR|LSN|SPEC|REV)-\d|\bREQ-[A-Z0-9]|\bREC-[A-Z]/;
/** Process jargon a screen words plainly (the term may stay inside a detail). */
const JARGON = /\b[Ee]xact subject\b|Spec-as-Source|Spec-as-Truth|\bGOD\b|\bgeneration\s*(?:\d|$)|\bask Stephen\b/;

// ---------- scan 1: the app's own literals ----------
function screenFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return n === "api" || n === "auth" ? [] : screenFiles(p);
    return /\.tsx?$/.test(n) && !/route\.ts$/.test(n) ? [p] : [];
  });
}
const tag = (p: ts.Node) => (ts.isJsxElement(p) ? p.openingElement.tagName.getText() : null);
/** In the body of a <details>: the nearest of <summary> (on screen) and <details> (folded away) decides. */
const insideDetails = (n: ts.Node): boolean => {
  for (let p: ts.Node | undefined = n.parent; p; p = p.parent) {
    if (tag(p) === "summary") return false;
    if (tag(p) === "details") return true;
  }
  return false;
};
/** Not prose: a module specifier, a type, an object key, or a string literal that is one identifier alone ("C-11" as the value a
 *  control sends or compares); JSX text is always prose. */
const codeOnly = (n: ts.Node): boolean => {
  const p = n.parent;
  return ts.isImportDeclaration(p) || ts.isExportDeclaration(p) || ts.isLiteralTypeNode(p) || ts.isExternalModuleReference(p)
    || (ts.isPropertyAssignment(p) && p.name === n) || (ts.isStringLiteral(n) && /^[A-Z]+-\d+$/.test(n.text));
};

/** Every app-written text of a module that matches the pattern outside a <details> body, as "file:line: text". */
function offending(file: string, text: string, pattern: RegExp): string[] {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out: string[] = [];
  const visit = (n: ts.Node) => {
    let s: string | null = null;
    if (ts.isJsxText(n)) s = n.text;
    else if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) s = n.text;
    if (s !== null && pattern.test(s) && !insideDetails(n) && !codeOnly(n))
      out.push(`${relative(SRC, file)}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}: ${s.trim().slice(0, 100)}`);
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

const files = [...screenFiles(join(SRC, "app")), ...screenFiles(join(SRC, "ui"))];
const scan = (pattern: RegExp) => files.flatMap((f) => offending(f, readFileSync(f, "utf8"), pattern));

/** Rendered markup with each <details> body folded away (its <summary> stays: it is on screen), tags removed. */
const onScreen = (html: string) => html.replace(/<details[^>]*>\s*(?:<summary[^>]*>([\s\S]*?)<\/summary>)?[\s\S]*?<\/details>/g, " $1 ").replace(/<[^>]+>/g, " ");
const RULE_IDS = /\b(?:C|DEC|AC|U|D|F|J|T|PRG|ADR|LSN|SPEC|REV)-\d[\w-]*|\bREQ-[A-Z0-9][\w-]*|\bREC-[A-Z][\w-]*/g;
const visibleIds = (html: string) => onScreen(html).match(RULE_IDS) ?? [];

describe("plain language: the app's own text (AC-55)", () => {
  it("scans the screen modules", () => expect(files.length).toBeGreaterThan(20));

  it("no screen text shows a rule or record identifier outside an expandable detail", () => {
    expect(scan(RULE_ID)).toEqual([]);
  });

  it("no screen text uses the process jargon outside an expandable detail", () => {
    expect(scan(JARGON)).toEqual([]);
  });

  it("the scan catches an identifier in text or a summary and lets one in a <details> body or in user data pass", () => {
    const src = `const a = <p>Approved under DEC-012</p>;
      const b = <details><summary>Rule C-13</summary>C-14 and {\`AC-\${n}\`}</details>;
      const c = \`blocked by REQ-UI-02\`;
      const d = <p>{criterion.id}</p>;
      const e = o.rule_id === "C-11" ? { "C-12": 1 } : null;`;
    const hits = offending(join(SRC, "x.tsx"), src, RULE_ID);
    expect(hits.map((h) => h.replace(/^.*: /, ""))).toEqual(["Approved under DEC-012", "Rule C-13", "blocked by REQ-UI-02"]);
  });

  it("the rendered check folds <details> bodies away and keeps summaries", () => {
    expect(visibleIds("<p>ok</p><details><summary>Why</summary>C-11, DEC-073</details>")).toEqual([]);
    expect(visibleIds("<li>K1 passed (U-06)</li>")).toEqual(["U-06"]);
    expect(visibleIds("<details><summary>approved — C-11</summary>x</details>")).toEqual(["C-11"]);
  });
});

describe("refusal messages (AC-55): one sentence saying what happened and what to do; the code only in the detail", () => {
  const r = (status: number, error?: string, message?: string) => ({ ok: false, status, data: error ? { error, message } : null });
  const codes: Array<[number, string]> = [[401, "UNAUTHENTICATED"], [403, "FORBIDDEN"], [404, "NOT_FOUND"], [409, "CONFLICT"], [412, "STALE"],
    [422, "UNPROCESSABLE"], [503, "UNAVAILABLE"], [500, "INTERNAL"]];

  it("each code of the API maps to its own single sentence that says what to do, without the code or a rule id", () => {
    const seen = new Set<string>();
    for (const [status, code] of codes) {
      const s = refusalSentence(r(status, code));
      expect(s, code).toMatch(/^[A-Z][^.;]*;[^.]+\.$/);   // one sentence: what happened; what to do.
      expect(s).not.toContain(code); expect(s).not.toMatch(RULE_ID); expect(s).not.toContain("GOD");
      seen.add(s);
    }
    expect(seen.size).toBe(codes.length);
  });

  it("names a refusal by its code, falls back on the HTTP status, and covers a network failure", () => {
    expect(refusalSentence(r(403, "FORBIDDEN"))).toBe(refusalSentence(r(400, "FORBIDDEN")));
    expect(refusalSentence(r(412))).toBe(refusalSentence(r(412, "STALE")));
    expect(refusalSentence(r(418))).toMatch(/^The request was refused;/);
    expect(refusalSentence(null)).toMatch(/^The server could not be reached;/);
    // status 0 is what api() resolves to when the request got no answer (REC-AUDIT-005 H12): the same sentence, no detail
    expect(refusalSentence({ ok: false, status: 0, data: null })).toMatch(/^The server could not be reached;/);
    expect(refusalDetail({ ok: false, status: 0, data: null })).toBeNull();
    expect(refusalDetail(r(422, "UNPROCESSABLE", "a review states what was examined (DEC-036)"))).toBe("UNPROCESSABLE (422): a review states what was examined (DEC-036)");
    expect(refusalDetail(r(500))).toBe("HTTP 500");
    expect(refusalDetail(null)).toBeNull();
  });

  it("a refusal with a server message leads with that message in plain words and the code's what-to-do; its rule ids and code only in the detail", () => {
    const gate = r(422, "UNPROCESSABLE", "unresolved blocking findings recorded on this subject (1); the raiser or the approver resolves each");
    const s = refusalSentence(gate);
    expect(s).toMatch(/^Unresolved blocking findings recorded on this subject \(1\); the raiser or the approver resolves each\b/);
    expect(s).not.toMatch(/check the fields/); expect(s).toMatch(/\.$/);
    expect(refusalSentence(r(409, "CONFLICT", "review required — the approver contributed to this subject (C-11)"))).toMatch(/^Review required — the approver contributed to this subject; .*reload the page/);
    expect(refusalSentence(r(422, "UNPROCESSABLE", "UNPROCESSABLE"))).toBe(refusalSentence(r(422, "UNPROCESSABLE")));   // the code as message: no message
    const html = renderToStaticMarkup(refusal(gate, "Not approved: ") as ReactElement);
    expect(onScreen(html)).toContain("Not approved: Unresolved blocking findings recorded on this subject");
  });

  it("one remedy: a server message that already says what to do gets no second one (review N2)", () => {
    expect(refusalSentence(r(422, "UNPROCESSABLE", "unresolved blocking findings recorded on this subject (1); the raiser or the approver resolves each")))
      .toBe("Unresolved blocking findings recorded on this subject (1); the raiser or the approver resolves each.");
    expect(refusalSentence(r(412, "STALE", "the configuration changed since the dry-run; dry-run again"))).toBe("The configuration changed since the dry-run; dry-run again.");
    // the end_admission act's membership race (revision v0.27.1): the act's own remedy only, no "reload the page" (review of 8b9dc7e84, L-2)
    for (const [msg, remedy] of [["the act stays proposed; try the approval again", "try the approval again"], ["no act is written; try the proposal again", "try the proposal again"]]) {
      const s412 = refusalSentence(r(412, "STALE", `[god:subject_stale] A membership of the person started while the act ran. Detail: a membership started after the act locked the person's projects; nothing changed, and ${msg}`));
      expect(s412.endsWith(`; ${remedy}.`), s412).toBe(true); expect(s412).not.toMatch(/reload the page/);
    }
    expect(refusalSentence(r(409, "CONFLICT", "an AI request for this conversation is already waiting or running; cancel it or wait for it to finish")))
      .toBe("An AI request for this conversation is already waiting or running; cancel it or wait for it to finish.");
    expect(refusalSentence(r(422, "UNPROCESSABLE", "name at least one task of the revision (bounded scope)"))).toBe("Name at least one task of the revision (bounded scope).");
    // no remedy in the message: the code's what-to-do follows, once
    expect(refusalSentence(r(422, "UNPROCESSABLE", "finding 3 is already resolved; a resolution is never changed")))
      .toBe("Finding 3 is already resolved; a resolution is never changed; deal with what it names, then try again.");
    // a FORBIDDEN reason is not followed by the approver/admin remedy, which names the wrong person for it (REC-AUDIT-005 domain-1#0)
    expect(refusalSentence(r(403, "FORBIDDEN", "only the requester cancels its request")))
      .toBe("Only the requester cancels its request; ask someone whose role allows it if this needs doing.");
    // every end-of-admission refusal, in each SDD state, carries one remedy: its own where it names one, otherwise the code's
    // (core:not_owner and core:admission_not_current name none), never both (review round 4, L-1); the declared core sentence ends with its period
    const generic: Partial<Record<AdmissionEndRefusal, string>> = { "core:not_owner": "; ask someone whose role allows it if this needs doing",
      "core:admission_not_current": "; reload the page, check what changed and try again" };
    for (const reason of Object.keys(ADMISSION_END_REFUSALS) as AdmissionEndRefusal[]) for (const sdd of ["on", "off", null, "not_named", "ended", "missing", "invalid"] as const) {
      const msg = admissionEndMessage(reason, { sdd });
      expect(refusalSentence(r(reason === "core:not_owner" ? 403 : 409, reason === "core:not_owner" ? "FORBIDDEN" : "CONFLICT", msg)), `${reason} ${sdd}`)
        .toBe(`${msg.replace(/\.$/, "")}${generic[reason] ?? ""}.`);
    }
    expect(admissionEndMessage("core:person_is_evidence_reviewer", { sdd: "off" }))
      .toBe("That person is the current evidence reviewer of a project; switch SDD on, on the Organization screen's Modules tab, then designate a replacement");
    // not entitled: the switch alone is refused, so the entitlement's statement comes before the act (REQ-ENT-04)
    expect(admissionEndMessage("core:person_is_evidence_reviewer", { sdd: "missing" }))
      .toBe("That person is the current evidence reviewer of a project. SDD (Spec-Driven Delivery) is not entitled on this installation: no entitlement file is installed. The operator installs an entitlement file that names it; then the organization owner switches it on, on the Organization screen's Modules tab; designate a replacement after that");
    // a state not read is not on (shownState; T-MOD01-08 audit, L-3): the SDD act alone could be refused, so the remedy leads with
    // SDD's switch; unread is said as unread, never as off (review round 10, L2); only while on is the act the remedy
    expect(admissionEndMessage("core:person_is_evidence_reviewer", { sdd: null }))
      .toBe("That person is the current evidence reviewer of a project; whether SDD is on could not be read; check the Organization screen's Modules tab, then designate a replacement");
    for (const reason of ["core:person_is_approver", "core:person_is_evidence_reviewer"] as const) {
      expect(admissionEndMessage(reason, { sdd: null }), reason).not.toMatch(/switch SDD on/);
      expect(admissionEndMessage(reason, { sdd: null }), reason).toMatch(/could not be read/);
      expect(admissionEndMessage(reason, { sdd: "on" }), reason).toBe(ADMISSION_END_REFUSALS[reason]);
    }
  });

  it("the export-kind refusal shows no process id (review N1)", () => {
    let msg = "";
    try { requireKind("handoff"); } catch (e) { msg = (e as Error).message; }
    expect(msg).not.toBe("");
    const s = refusalSentence(r(422, "UNPROCESSABLE", msg));
    expect(s).not.toMatch(RULE_ID); expect(s).not.toMatch(/\bSDD-/);
  });

  it("renders the sentence on screen and the code and server message only inside the detail", () => {
    const html = renderToStaticMarkup(refusal(r(409, "CONFLICT", "review required — the approver contributed to this subject (C-11)"), "Not done: ") as ReactElement);
    expect(onScreen(html)).toContain("Not done: Review required — the approver contributed to this subject");
    expect(onScreen(html)).not.toContain("CONFLICT"); expect(visibleIds(html)).toEqual([]);
    expect(html).toMatch(/<details data-refusal="">[\s\S]*CONFLICT \(409\): review required[\s\S]*\(C-11\)[\s\S]*<\/details>/);
  });

  it("a declared rule code in a message ([core:], [god:], [module:], [team:]) goes to the detail, never the sentence (review round 1)", () => {
    expect(plain("[core:not_owner] Only the organization owner does this.")).toEqual({ text: "Only the organization owner does this.", refs: ["core:not_owner"] });
    expect(plain("[god:not_owner] Only the organization owner grants or revokes GOD.").refs).toEqual(["god:not_owner"]);
    expect(plain("[module:not_owner] Only the organization owner switches a module on or off.").text).toBe("Only the organization owner switches a module on or off.");
    expect(plain("[module:sdd:off] SDD is off.").refs).toEqual(["module:sdd:off"]);
    expect(plain("[team:not_owner] Only S.").refs).toEqual(["team:not_owner"]);
    // the answers as the routes send them, each reason as the route sets it (tests/api/god_grants.test.ts): a god or core refusal
    // whose reason shares the name not_owner with a team code reads its own message, never the team's sentence (review round 2, L-c)
    const answer = (reason: string, message: string) => ({ ok: false, status: 403, data: { error: "FORBIDDEN", reason, message } });
    const ASK = "; ask someone whose role allows it if this needs doing.";
    const cases: Array<[string, string, string]> = [
      ["god:not_owner", "[god:not_owner] Only the organization owner grants or revokes GOD.",
        `Only the organization owner grants or revokes the override right${ASK}`],
      ["core:not_owner", "[core:not_owner] Only the organization owner does this.", `Only the organization owner does this${ASK}`],
      ["core:not_admitted", "[core:not_admitted] Only an admitted person does this.", `Only an admitted person does this${ASK}`],
      ["team:not_owner", `[team:not_owner] ${TEAM_CODES.not_owner.sentence}`, `${TEAM_CODES.not_owner.sentence} ${teamClears("not_owner", `[team:not_owner] ${TEAM_CODES.not_owner.sentence}`)}`],
    ];
    for (const [reason, message, shown] of cases) {
      expect(refusalSentence(answer(reason, message)), message).toBe(shown);
      expect(refusalDetail(answer(reason, message)), message).toContain(message);
    }
  });
  it("every GOD refusal sentence and remedy reads plainly: the override right, an override act, the override record (review round 2, L-b)", () => {
    const plainly: Record<GodCode, [string, string]> = {
      god_record_append_only: ["An override record entry is never changed or deleted, also not by an override act.", "Nobody: a correction is a new entry that cites the entry it corrects."],
      not_owner: ["Only the organization owner grants or revokes the override right.", "The organization owner, on the Organization screen; or an override act that names this rule."],
      standing_statement_missing: ["A grant of the override right to an agent or service identity needs the standing statement of the risks the organization owner approves with it.",
        "The organization owner approves the standing statement with the grant."],
      statement_not_approved: ["An override act runs only once its approver approves the statement of the risks, naming that statement's fingerprint.", "The act's approver approves the statement as it was shown."],
      statement_stale: ["The statement no longer describes the act: the holding, the subject or what the statement lists changed after it was stated.", "The holder proposes the act again, and its approver approves the new statement."],
      not_god_holder: ["Only a current override-right holder proposes an override act.", "The organization owner grants the override right first."],
      direction_missing: [GOD_CODES.direction_missing.sentence, GOD_CODES.direction_missing.clears],
      credential_expired: [GOD_CODES.credential_expired.sentence, GOD_CODES.credential_expired.clears],
      act_not_usable: ["This override act cannot be used here: it is not applied, already used, too old, of another holder or subject, or its holder is no longer a current override-right holder.",
        GOD_CODES.act_not_usable.clears],   // revision v0.26.2
      // revision v0.26.7 (DEC-399): the act path's own refusals, never set aside
      not_act_party: ["Only an override act's holder, its approver and the organization owner see the act.", GOD_CODES.not_act_party.clears],
      act_not_proposed: ["Only a proposed override act is approved or cancelled.", GOD_CODES.act_not_proposed.clears],
      subject_stale: [GOD_CODES.subject_stale.sentence, GOD_CODES.subject_stale.clears],
      holder_not_admitted: ["Only an admitted person is granted the override right.", GOD_CODES.holder_not_admitted.clears],
      statement_not_for_person: ["A person is granted the override right without a standing statement; it goes with a grant to an agent or service identity.",
        GOD_CODES.statement_not_for_person.clears],
      identity_retired: ["This agent or service identity is retired: it is not granted the override right, and no direction token is made for it.",
        GOD_CODES.identity_retired.clears],
      direction_not_admitted: [GOD_CODES.direction_not_admitted.sentence, GOD_CODES.direction_not_admitted.clears],
      not_direction_maker: [GOD_CODES.not_direction_maker.sentence, GOD_CODES.not_direction_maker.clears],
      identity_unattended: [GOD_CODES.identity_unattended.sentence, GOD_CODES.identity_unattended.clears],
      // revision v0.26.8 (T-GOD02-09): the correction, the answerable person and the direction token's life; settable under revision v0.29
      not_corrector: ["Only the organization owner records a correction of an override record entry.", GOD_CODES.not_corrector.clears],
      not_answerable_changer: [GOD_CODES.not_answerable_changer.sentence, GOD_CODES.not_answerable_changer.clears],
      not_token_revoker: [GOD_CODES.not_token_revoker.sentence, GOD_CODES.not_token_revoker.clears],
      direction_expiry_too_far: [GOD_CODES.direction_expiry_too_far.sentence, GOD_CODES.direction_expiry_too_far.clears],
      // revision v0.27 (T-CH01-01): S's session-only acts; settable under revision v0.29 (T-GOD03-01)
      session_only: ["This act is done only in the organization owner's signed-in browser session.", "The organization owner, signed in, in the browser. An override act can do it when it names this code."],
      // revision v0.29 (T-GOD03-01): the cancel's own code and the fixed time of a direction token, never set aside
      recovery_cancel_not_owner: ["The owner recovery waits, and only the command of the operator on the server stops it. While it waits, no override act changes it, the owner role is not handed over, and no maintenance window starts.",
        GOD_CODES.recovery_cancel_not_owner.clears],
      owner_access_ended: [GOD_CODES.owner_access_ended.sentence, GOD_CODES.owner_access_ended.clears],
      token_created_fixed: ["The time when a direction token was made is never changed, also not by an override act.", GOD_CODES.token_created_fixed.clears],
      identity_change_person_only: ["An override act changes whether an account is a person or an identity, or registers, changes or retires an agent or service identity, only when a person holds the act.",
        "The organization owner does it, or a person who is a current override-right holder does it in an act of their own."],
      credential_change_person_only: ["Only an override act of a person issues a credential of an agent or service identity, changes whom one names or its fingerprint, or makes one valid for longer or valid again.",
        "The organization owner does it, or a person who is a current override-right holder does it in an act of their own."],
      pairing_own_account_only: ["An override act issues a pairing or a paired credential only for the account of its own holder. It moves none to another account, and it changes no value that decides who can use one of another account, and no address of a registered client.", GOD_CODES.pairing_own_account_only.clears],
      approver_missing: ["The person who approved this agent's grant of the override right has no account now, so nobody answers for the act.", GOD_CODES.approver_missing.clears],
      secret_in_input: ["An input of this override act holds a secret value, or a value that is no fingerprint in a field for the fingerprint of a secret.", GOD_CODES.secret_in_input.clears],
      owner_identity_unattended: ["An agent or service identity that runs unattended proposes no override act while it is the organization owner: no person approved a standing statement for that.",
        "The installation's operator starts the owner recovery. Or another current override-right holder first grants the override right to this identity with a standing statement, by an override act, and then hands the owner's role over to an admitted person, by an override act."],
    };
    for (const [code, c] of Object.entries(GOD_CODES) as Array<[GodCode, { sentence: string; clears: string }]>) {
      expect([plain(`[god:${code}] ${c.sentence}`).text, plain(c.clears).text], code).toEqual(plainly[code]);
    }
    // each `also` sentence and its remedy read plainly too (review round 10, A-L3)
    const [inside] = GOD_CODES.act_not_usable.also;
    expect(plain(`[god:act_not_usable] ${inside.sentence}`)).toEqual({ text: "This override act cannot be used here: it is used inside another override act's work.", refs: ["god:act_not_usable"] });
    expect(plain(inside.clears).text).toBe("Nobody at the screen: the code that calls the act calls it outside another override act's work.");
    // grant_god's refusal of the statement with a person's grant (0147; review round 3, L1)
    expect(plain("the standing statement goes with a grant to an agent or service identity; a person is granted GOD without it").text)
      .toBe("the standing statement goes with a grant to an agent or service identity; a person is granted the override right without it");
  });
  it("plain() moves only the SDD process's own ids; a package's criterion ids stay as written", () => {
    expect(plain("criterion C-1 has no task; see D-2 and U-3")).toEqual({ text: "criterion C-1 has no task; see D-2 and U-3", refs: [] });
    expect(plain("criteria AC-1 and C-7 (AC-1, C-2) are not covered").text).toBe("criteria AC-1 and C-7 (AC-1, C-2) are not covered");
    const p = plain("approved under C-11 by DEC-045 per D-026 and U-06 (REQ-UI-02, C-05a)");
    expect(p.text).toBe("approved under the review by another member by a process rule per a process rule and a process rule");
    expect(p.refs).toEqual(["REQ-UI-02, C-05a", "C-11", "DEC-045", "D-026", "U-06"]);
  });

  // review round 1: only "finding F-n" was reworded, so "only the member who raised F-3 resolves it" showed "raised F-3"
  it("plain() words every standalone finding number, and nothing that only contains one", () => {
    expect(plain("only the member who raised F-3 or the approver resolves it").text).toBe("only the member who raised finding 3 or the approver resolves it");
    expect(plain("finding F-12 is already resolved").text).toBe("finding 12 is already resolved");
    expect(plain("criterion F-1 has no deciding check; see F-8.").text).toBe("criterion F-1 has no deciding check; see F-8.");   // a package's own ids stay as written
    expect(readFileSync(join(SRC, "ui", "refusal.tsx"), "utf8")).not.toMatch(/\(\?<[!=]/);   // no lookbehind: it does not parse on older Safari
    expect(plain("REF-3, F-3a, F-x, AF-3 and X-F-3 stay").text).toBe("REF-3, F-3a, F-x, AF-3 and X-F-3 stay");
    expect(refusalSentence(r(422, "UNPROCESSABLE", "finding F-3 is already resolved"))).not.toMatch(/F-3/);
  });

  it("Plain moves the rule references of a server text into a detail", () => {
    const html = renderToStaticMarkup(createElement(Plain, { text: "no contribution declared (U-06)" }));
    expect(onScreen(html).trim()).toMatch(/^no contribution declared\s+Rules$/);
    expect(html).toContain("U-06");
    expect(renderToStaticMarkup(createElement(Plain, { text: "All checks pass" }))).toBe("All checks pass");
    expect(visibleIds(renderToStaticMarkup(createElement(Plain, { text: "generated scope (AC-42): the approver cannot review for C-11; another member reviews" })))).toEqual([]);
  });
});

// ---------- scan 2: rendered pages with the database's own text ----------
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb result of a transition function; the tests read its documented fields
const q = async (fn: string, args: unknown[]) => (await state.db!.query<{ r: any }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const rid = () => randomUUID();
const content = (plan: string) => JSON.stringify({ spec_set: { title: "S", text: "..." }, policy_version: "CONST-SDD-001 v0.6",
  adr_refs: [], plan: { text: plan }, tasks: [{ id: "W1" }], criteria: [{ id: "K1", text: "t", check: "c" }] });
const page = async (el: Promise<ReactElement>) => renderToStaticMarkup(await el);

describe("plain language: rendered pages (AC-55)", () => {
  beforeAll(async () => { await boot(); as(U.stephen); });

  it("project, package, revision, delivery and administration pages show no rule id outside a detail", async () => {
    await q("grant_god", [U.stephen, U.stephen, rid()]);
    const pkg = (await q("create_package", [state.project, "Plain", U.stephen, rid()])).package_id;
    const draft = await q("create_revision", [pkg, null, content("no declaration yet"), U.demo, rid()]);   // readiness blocker from the database
    const r = await q("create_revision", [pkg, null, content("the approver wrote it"), U.stephen, rid()]);
    await q("declare_contribution", [r.revision_id, U.stephen, "authored", null, U.stephen, rid()]);
    await q("mark_ready", [r.revision_id, r.content_sha256, U.stephen, rid()]);
    const o = await overrideByAct(q, [state.project, "C-11", "revision", r.revision_id, r.content_sha256, "no second member available this week", U.stephen, rid()]);
    await q("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, rid(), o.override_id]);
    const s = await q("submit_delivery", [pkg, null, "Delivery plain", r.revision_id, r.content_sha256, "commit-plain", null, null, "[]",
      JSON.stringify([{ criterion_id: "K1", result: "pass", summary: "ok" }]), null, U.demo, rid()]);
    await q("raise_finding", [s.submission_id, s.content_sha256, "blocking", "K1", "no test yet", U.demo, rid()]);
    const pages = {
      project: await page(ProjectPage({ params: Promise.resolve({ projectId: state.project }) })),
      package: await page(PackagePage({ params: Promise.resolve({ projectId: state.project, packageId: pkg }) })),
      draft: await page(RevisionPage({ params: Promise.resolve({ projectId: state.project, packageId: pkg, revisionId: draft.revision_id }) })),
      revision: await page(RevisionPage({ params: Promise.resolve({ projectId: state.project, packageId: pkg, revisionId: r.revision_id }) })),
      delivery: await page(DeliveryPage({ params: Promise.resolve({ projectId: state.project, packageId: pkg, deliveryId: s.delivery_id }) })),
      admin: await page(AdminPage()),
    };
    expect(pages.draft).toContain("no contribution declared");          // the states are on screen …
    expect(pages.revision).toContain("no second member available this week");
    expect(pages.delivery).toContain("no test yet");
    for (const [name, html] of Object.entries(pages)) expect(visibleIds(html), `${name}: ${onScreen(html).match(/.{0,80}\b[A-Z]+-\d.{0,40}/)?.[0]}`).toEqual([]);   // … without their rule ids
  });
});

describe("plain() rewords GOD (AC-55)", () => {
  it("never shows the term on screen", async () => {
    const { plain } = await import("@/ui/refusal");
    expect(plain("A GOD override was recorded by the GOD holder").text).toBe("A rule override was recorded by the override-right holder");
  });
});
