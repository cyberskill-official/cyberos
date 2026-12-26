// What a screen says to a signed-in person who is not admitted now (REQ-KEY-09; state audit of GOD, L-9). The person can be new, or
// the person's admission ended. The person can also be the organization owner, who waits for nobody else: the Organization screen stays
// open to the owner. My work, My workstation and My AI keys take their words from here.
import Link from "next/link";
import type { ReactElement } from "react";

/** The owner's own way out, with no full stop: the sentence goes on or ends in the place that uses it. */
export const ADMIT_YOURSELF: ReactElement = <>Admit yourself again on the <Link href="/admin#admission">Organization</Link> screen</>;

/** `refused`: what the person cannot do now, as the end of a sentence. */
export const notAdmittedNow = (refused: string, owner: boolean): ReactElement => (
  <>Your account is not admitted now, so {refused}. {owner ? <>You are the organization owner. {ADMIT_YOURSELF}.</> : "Ask your organization owner to admit it."}</>);
