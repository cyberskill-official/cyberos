// Connecting a workstation as three numbered steps, each with its state (REQ-J01-07 (3), AC-67; T-UX01-03): get a pairing code,
// run the pairing command, confirm the workstation (its attestation, spec §10). Derived only from the person's own records; a
// state goes back to "to do" when its pairing or attestation is revoked or expires. Pairing and attestation themselves are unchanged.

export type StepState = "done" | "to do" | "waiting";
export type WorkstationFacts = {
  /** false when the account is known not to be admitted; null when that could not be read (then nothing is said to wait). */
  admitted: boolean | null;
  /** An issued pairing code that is neither used nor expired. */
  openCode: boolean;
  /** A paired device that is not revoked. */
  paired: boolean;
  /** A paired device with a current attestation. */
  confirmed: boolean;
};
export type Step = { n: 1 | 2 | 3; title: string; state: StepState; note: string };

export function workstationSteps(f: WorkstationFacts): Step[] {
  const wait = f.admitted === false;
  const st = (done: boolean): StepState => (done ? "done" : wait ? "waiting" : "to do");
  const waiting = "Waiting on the organization owner, who admits your account first.";
  return [
    { n: 1, title: "Get a pairing code", state: st(f.openCode || f.paired), note: wait ? waiting : "A one-time code, valid for 10 minutes." },
    { n: 2, title: "Run the pairing command", state: st(f.paired), note: wait ? waiting : "On your workstation, in the repository's app folder, within 10 minutes of getting the code." },
    { n: 3, title: "Confirm this workstation", state: st(f.confirmed), note: wait ? waiting : "Record its attestation: what the connector runs, for at most 30 days." },
  ];
}

/** The step a screen marks as its primary action: the first one not done, when it is taken on this screen (step 2 is a command
 *  run on the workstation, so it marks nothing). */
export const nextStep = (steps: Step[]): 1 | 3 | null => {
  const s = steps.find((x) => x.state !== "done");
  return s && s.state === "to do" && s.n !== 2 ? s.n : null;
};
