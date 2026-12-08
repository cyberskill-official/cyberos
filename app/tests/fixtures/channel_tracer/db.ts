// The canaries of the channel tracer (tests/channels_declaration.test.ts; review M1 of 23ef95cef). No test runs this code.
// The tracer reads these files as text. Each planted call names a function that does not exist.
export const db = { rpc: (fn: string, args?: unknown): unknown => [fn, args] };
export function call<T>(client: typeof db, fn: string, args?: unknown): T {
  return client.rpc(fn, args) as T;
}
export const make = (client: typeof db) => client;
