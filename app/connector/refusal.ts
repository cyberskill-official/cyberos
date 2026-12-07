// The former words of a coded refusal, shared by the workstation's connector (worker.ts) and the app's routes (app/api/_lib.ts,
// domain/providers). The file imports nothing, so a route that reads it loads no part of the connector. It sits in connector/,
// whose package.json declares ES modules: under src/, `node connector/cli.ts` would warn on every run that the module type is not
// declared (review of 7977ca3a9, L-4).
/** The former words of a refusal. Since migration 0156 (T-GOD02-04c) the server's message starts with its code and declared
 *  sentence. A rule's former words follow `Detail: `. A fact's (sdd:input_shape, sdd:record_missing) follow the sentence's `: `.
 *  A message with no code is returned as it is, so an older server is read as before. */
export function refusalWords(message: string): string {
  if (!/^\[[a-zC0-9:_-]+\] /.test(message)) return message;
  const d = message.indexOf(" Detail: ");
  if (d >= 0) return message.slice(d + " Detail: ".length);
  const c = message.indexOf(": ");
  return c >= 0 ? message.slice(c + 2) : message;
}
