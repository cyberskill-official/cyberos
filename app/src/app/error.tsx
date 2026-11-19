"use client";
// Error boundary for every page (REC-AUDIT-004 F-056; spec section 13: failures are explicit, manual work stays available): a
// render error shows a recoverable message instead of a blank page. Nothing is retried or substituted automatically.
export default function ErrorBoundary({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main role="alert">
      <h1>Something on this screen failed</h1>
      <p>Nothing was recorded by this failure. Records already saved are unaffected.{error.digest ? <> Reference: <code>{error.digest}</code>.</> : null}</p>
      <p><button onClick={() => reset()}>Try the screen again</button> <a href="/">Go to My work</a></p>
    </main>
  );
}
