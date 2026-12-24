// The words of the pairing screens (T-CH01-02): a credential's source and state, read from channels.ts's declared values, so a
// value that the declaration adds has no screen text until it is written here (the type check fails).
import type { CredentialSource, CredentialState } from "@/domain/channels";
import type { PairedCredentialRow } from "@/domain/pairing";
import { when } from "@/ui/ItemList";

export const SOURCE_TEXT: Record<CredentialSource, string> = { cli: "the CLI", remote_mcp: "remote MCP" };
export const STATE_TEXT: Record<CredentialState, string> = { valid: "valid", expired: "expired", revoked: "revoked" };
/** The name of a credential in its revoke control. Two MCP clients can give one name, so the control also says when it was paired. */
export const credentialText = (c: Pick<PairedCredentialRow, "name" | "source" | "created_at">): string =>
  c.source === "remote_mcp" ? `${c.name} (${SOURCE_TEXT[c.source]}, paired ${when(c.created_at)})` : c.name;
/** Beside a list with a valid remote MCP credential while S's switch is off (T-CH01-05). */
export const REMOTE_MCP_OFF_NOTE = "Remote MCP is off, so each request with a remote MCP credential is refused until the organization owner turns it on.";
