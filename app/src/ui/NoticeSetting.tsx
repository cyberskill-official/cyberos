"use client";
// A person's own email notices on My work (T-DAY01-05; spec REQ-DAY-05, AC-78; ADR-012 point 2): on by default, turned off or on for
// oneself only (PUT /api/v1/me/notices, no person identifier), through the shared action hook. While the installation's mail settings
// are not verified it says so: the setting is kept, and has no effect until they are.
import { useAction } from "@/ui/announce";
import { UNATTENDED_NOTICE } from "@/ui/noticeText";

export function NoticeSetting({ on, verified }: { on: boolean; verified: boolean }) {
  const { run, busy, region } = useAction({ lead: "Not saved: " });
  return (
    // inside the first-run panel, beside the roles (ADR-012 point 2), so My work keeps at most five sections (REQ-UI-03 (4))
    <div data-notice-setting><h3>Email notices</h3>
      {!verified && <p>Email is not set up for this organization.</p>}
      <p>{on ? "Email notices are on: you get an email when more things wait for you. It gives only the number of these things and the links to them."
        : "Email notices are off."} {UNATTENDED_NOTICE}{on && " You get each of the two emails at most once an hour."}</p>
      <button disabled={busy} onClick={() => void run({ url: "/api/v1/me/notices", stateful: true, method: "PUT", body: { on: !on } }, on ? "Email notices are off." : "Email notices are on.")}>
        {on ? "Turn email notices off" : "Turn email notices on"}
      </button>
      {region}
    </div>
  );
}
