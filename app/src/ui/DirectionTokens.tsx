"use client";
// Direction tokens with their states (spec REQ-GOD-09; revision v0.26.8, T-GOD02-09). The screens say "override act" for a GOD act
// (AC-55). My account lists the person's own tokens. The Organization screen lists the tokens of each identity for the organization
// owner. Beside a token that is not valid, it lists the proposed acts that carry the token, each with the owner's cancel control.
// The state comes from the server (direction_token_state); this file does not compute it. Revoke and cancel use the shared action
// hook: busy until settled, one request id for each intent, the result announced and the page read again.
import type { ReactNode } from "react";
import { useAction } from "@/ui/announce";
import { pageStateMoved } from "@/ui/outcomes";
import { when } from "@/ui/ItemList";
import { GOD_RECORD_KIND_NAMES, tokenStateText } from "@/domain/god";
import type { DirectionTokenView, WaitingAct } from "@/domain/godActs";
import { PRIMARY } from "./primary";

export { tokenStateText };
const kindName = (k: string) => (GOD_RECORD_KIND_NAMES as Record<string, string>)[k] ?? k;

/** Proposed acts, each with the owner's cancel control. `says`: why the act is in this list. */
function CancelActs({ acts, says, run, busy }: { acts: WaitingAct[]; says: (a: WaitingAct) => ReactNode } & Pick<ReturnType<typeof useAction>, "run" | "busy">) {
  if (acts.length === 0) return null;
  return (
    <ul>{acts.map((a) => (
      <li key={a.act_id} data-waiting-act={a.act_id}>Proposed override act on {kindName(a.subject_kind)}, {when(a.created_at)}, {says(a)}.{" "}
        <a href={`/god/acts/${a.act_id}`}>Read its statement</a>{" "}
        <button disabled={busy} onClick={() => void run({ url: `/api/v1/god/acts/${a.act_id}/cancellation`, body: {} },
          "The override act is cancelled: nothing changed and no entry was added.")}>Cancel this act</button>
        <details><summary>Operation</summary><code>{a.operation}</code></details>
      </li>))}</ul>);
}

/** The proposed acts whose holding changed, on the GOD page for the organization owner (spec REQ-GOD-09; revision v0.44,
 *  T-GOD02-10). The holder may not be able to cancel them. The server gives the list. */
export function ChangedActList({ acts }: { acts: WaitingAct[] }) {
  const { run, region, busy } = useAction({ lead: "Not done: ", refreshAfter: pageStateMoved });
  return (
    <div data-changed-acts>
      <CancelActs acts={acts} says={(a) => <>proposed by <bdi>{a.holder ?? "a person with no account"}</bdi></>} run={run} busy={busy} />
      {region}
    </div>
  );
}

/** `who`: name the identity (My account) or the token's person (the Organization screen). `cancel`: offer the owner's cancel of
 *  the proposed acts beside a token that is not valid. */
export function DirectionTokenList({ tokens, who, cancel = false }: { tokens: DirectionTokenView[]; who: "identity" | "person"; cancel?: boolean }) {
  const { run, region, busy } = useAction({ lead: "Not done: ", refreshAfter: pageStateMoved });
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
              <button disabled={busy} {...(t.token_id === primary ? PRIMARY : {})}
                onClick={() => void run({ url: `/api/v1/god/direction-tokens/${t.token_id}/revocation`, body: {} },
                `The direction token ${name} is revoked. An act that carries it is no longer proposed or approved.`)}>Revoke this token</button></>}
            {cancel && <CancelActs acts={t.waiting_acts ?? []} says={() => "waits on this token"} run={run} busy={busy} />}
          </li>);
      })}</ul>
      {region}
    </div>
  );
}
