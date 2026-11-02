import Link from "next/link";
// 404 for a missing thing or a project the person is not a member of: the same words for both, so a project's existence is never
// confirmed to a non-member (denial-page-status, 1A). Plain language with what to do next (REQ-UI-02); Next's default shows a bare
// "404" and no way back.
export default function NotFound() {
  return <main><p>Not found. <Link href="/">Back to your projects</Link></p></main>;
}
