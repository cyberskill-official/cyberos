import Link from "next/link";
import { ArrivalHeading } from "@/ui/ArrivalHeading";
import { frameData } from "@/ui/load";
import { Frame, SignInScreen } from "@/ui/Shell";
// 404 for a missing thing or a project the person is not a member of: the same words for both, so a project's existence is never
// confirmed to a non-member (denial-page-status, 1A). Plain language with what to do next (REQ-UI-02). Signed out, every address
// shows the sign-in screen (REQ-J01-07 (1)); signed in, the frame (REQ-UI-03 (1)).
export default async function NotFound() {
  const frame = await frameData();
  if (!frame.account) return <SignInScreen />;
  return <><Frame {...frame} /><main id="main" tabIndex={-1}><ArrivalHeading>Not found</ArrivalHeading><p data-purpose>Not found. This page does not exist, or it belongs to a project you are not a member of. <Link href="/">Go to My work</Link></p></main></>;
}
