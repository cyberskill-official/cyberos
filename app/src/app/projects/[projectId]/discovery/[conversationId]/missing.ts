// Where AI assistance is unavailable on a discovery screen, the step that is missing and who takes it (REQ-J01-07 (4), AC-67;
// T-UX01-03), from facts the viewer may already read: the project's AI pause, the profiles of the project's profile view, and the
// viewer's own roles. In the order create_inference_request refuses (discoveryAiState): paused first, then the default profile.
export type MissingStep = { step: string; actor: "member" | "project approver" | "organization owner"; href: string; yours: boolean };

export function aiMissingStep(settings: { ai_paused: boolean } | null, profiles: ReadonlyArray<{ is_default: boolean; enabled: boolean }> | null,
  viewer: { projectId: string; approver: boolean; owner: boolean }): MissingStep | null {
  // the project approver's AI controls (pause, the default profile) are on the project's People and settings tab (T-UX01-05)
  const project = `/projects/${viewer.projectId}?tab=people`;
  if (settings?.ai_paused) return { step: "Resume AI assistance for this project", actor: "project approver", href: project, yours: viewer.approver };
  if (profiles === null || profiles.some((p) => p.is_default && p.enabled)) return null;   // unread: the reason stands alone
  if (!profiles.some((p) => p.enabled)) return { step: "Enable an AI profile for the organization", actor: "organization owner", href: "/admin?tab=ai#ai-profiles", yours: viewer.owner };   // the Organization screen's AI tab (T-UX01-08)
  return { step: "Choose an enabled AI profile as this project's default", actor: "project approver", href: project, yours: viewer.approver };
}
