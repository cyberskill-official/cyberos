"use client";
// Direction tokens with their states (spec REQ-GOD-09; revision v0.26.8, T-GOD02-09). The screens say "override act" for a GOD act
// (AC-55). My account lists the person's own tokens. The Organization screen lists the tokens of each identity for the organization
// owner. Beside a token that is not valid, it lists the proposed acts that carry the token, each with the owner's cancel control.
// The state comes from the server (direction_token_state); this file does not compute it. Revoke and cancel use the shared action
// hook: busy until settled, one request id for each intent, the result announced and the page read again.
import { useAction } from "@/ui/announce";
import { when } from "@/ui/ItemList";
import { DIRECTION_TOKEN_STATES, GOD_RECORD_KIND_NAMES, isDirectionTokenState } from "@/domain/god";
import type { DirectionTokenView } from "@/domain/godActs";

/** A token's state in plain words; an unknown state as the server wrote it. */
export const tokenStateText = (s: string) => (isDirectionTokenState(s) ? DIRECTION_TOKEN_STATES[s] : s);
const kindName = (k: string) => (GOD_RECORD_KIND_NAMES as Record<string, string>)[k] ?? k;

/** `who`: name the identity (My account) or the token's person (the Organization screen). `cancel`: offer the owner's cancel of
 *  the proposed acts beside a token that is not valid. */
export function DirectionTokenList({ tokens, who, cancel = false }: { tokens: DirectionTokenView[]; who: "identity" | "person"; cancel?: boolean }) {
  const { run, region, busy } = useAction({ lead: "Not done: " });
  if (tokens.length === 0) return <p>No direction token.</p>;
  // My account's primary action is the revoke control of the first valid token; with no valid token there is none (PRIMARY_ACTIONS,
  // spec section 13). The Organization screen marks none here: its primary action is the admission of a waiting person.
  const primary = who === "identity" ? tokens.find((t) => t.state === "valid")?.token_id : undefined;
  return (
    <div>
      <ul data-direction-tokens>{tokens.map((t) => {
        const name = who === "identity" ? `for ${t.identity_name ?? "an agent"}` : `made by ${t.person ?? "a person"}`;
        return (
          <li key={t.token_id} data-token-state={t.state}>
            Direction token {name}, made {when(t.created_at)}: <strong>{tokenStateText(t.state)}</strong>
            {t.state === "revoked" && t.revoked_at ? ` ${when(t.revoked_at)}` : t.state === "valid" ? `, until ${when(t.expires_at)}` : ""}
            <details><summary>Session</summary><code>{t.session_id}</code></details>
            {t.state !== "revoked" && <>{" "}
              <button disabled={busy} {...(t.token_id === primary ? { className: "cs-button", "data-variant": "primary", "data-primary-action": true } : {})}
                onClick={() => void run({ url: `/api/v1/god/direction-tokens/${t.token_id}/revocation`, body: {} },
                `The direction token ${name} is revoked. An act that carries it is no longer proposed or approved.`)}>Revoke this token</button></>}
            {cancel && (t.waiting_acts ?? []).length > 0 && (
              <ul>{(t.waiting_acts ?? []).map((a) => (
                <li key={a.act_id} data-waiting-act={a.act_id}>Proposed override act on {kindName(a.subject_kind)}, {when(a.created_at)}, waits on this token.{" "}
                  <a href={`/god/acts/${a.act_id}`}>Read its statement</a>{" "}
                  <button disabled={busy} onClick={() => void run({ url: `/api/v1/god/acts/${a.act_id}/cancellation`, body: {} },
                    "The override act is cancelled: nothing changed and no entry was added.")}>Cancel this act</button>
                  <details><summary>Operation</summary><code>{a.operation}</code></details>
                </li>))}</ul>)}
          </li>);
      })}</ul>
      {region}
    </div>
  );
}
