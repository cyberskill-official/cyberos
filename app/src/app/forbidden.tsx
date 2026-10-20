import Link from "next/link";
// 403 for an admitted user whose role does not allow the page (denial-page-status, 1A). Plain language with what to do next
// (REQ-UI-02); Next's default shows a bare "403" and no way back.
export default function Forbidden() {
  return <main><p>Your role does not allow this page. <Link href="/">Back to your projects</Link></p></main>;
}
