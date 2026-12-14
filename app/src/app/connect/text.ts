// The words of the pairing screens (T-CH01-02): a credential's source and state, read from channels.ts's declared values, so a
// value that the declaration adds has no screen text until it is written here (the type check fails).
import type { CredentialSource, CredentialState } from "@/domain/channels";

export const SOURCE_TEXT: Record<CredentialSource, string> = { cli: "the CLI", remote_mcp: "remote MCP" };
export const STATE_TEXT: Record<CredentialState, string> = { valid: "valid", expired: "expired", revoked: "revoked" };
