import Link from "next/link";
import { ArrivalHeading } from "@/ui/ArrivalHeading";
import { frameData } from "@/ui/load";
import { Frame } from "@/ui/Shell";
// 403 for an admitted user whose role does not allow the page (denial-page-status, 1A). Plain language with what to do next
// (REQ-UI-02); Next's default shows a bare "403" and no way back. With the frame (REQ-UI-03 (1)).
export default async function Forbidden() {
  return <><Frame {...await frameData()} /><main id="main" tabIndex={-1}><ArrivalHeading>Not allowed</ArrivalHeading><p data-purpose>Your role does not allow this page. <Link href="/">Go to My work</Link></p></main></>;
}
