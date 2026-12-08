// The request's channel, carried to the database (ADR-017 points 2 and 4; T-CH01-01). The request reader (app/src/app/api/_lib.ts)
// decides the channel from how the request was signed in and runs the route inside runWithChannel. withChannel wraps a database
// client: each call of a function of channels.ts CHANNEL_FUNCTIONS gets `p_channel` from here, so no route passes a channel of
// its own and none passes another than the reader's. Outside a route (a page, a job) no bearer is read, so the channel is
// `session`: a page signs in only by the browser session, and the job routes run as the one-argument functions read.
import { AsyncLocalStorage } from "node:async_hooks";
import { takesChannel, type Channel } from "@/domain/channels";

const current = new AsyncLocalStorage<{ channel: Channel }>();

/** Runs fn with the reader's channel for every database call it makes. */
export const runWithChannel = <T>(channel: Channel, fn: () => Promise<T>): Promise<T> => current.run({ channel }, fn);
/** The request's channel: the reader's, else `session` outside a route. */
export const currentChannel = (): Channel => current.getStore()?.channel ?? "session";
/** Changes the channel of the request that runs now (the reader sets it once it has read the bearer). */
export function setChannel(channel: Channel) {
  const store = current.getStore();
  if (!store) throw new Error("setChannel: no request is running (runWithChannel)");
  store.channel = channel;
}

/** A client whose calls of a channel function carry the request's channel. A caller that names `p_channel` itself is refused, so
 *  the reader's channel is the only one (ADR-017 point 4). */
export function withChannel<C extends object>(db: C): C {
  return new Proxy(db, {
    get(target, prop, receiver) {
      if (prop !== "rpc") return Reflect.get(target, prop, receiver);
      return (fn: string, args?: Record<string, unknown>, ...rest: unknown[]) => {
        if (args && Object.hasOwn(args, "p_channel")) throw new Error(`${fn}: the channel is the request reader's; the caller does not name it`);
        const withArg = takesChannel(fn) ? { ...(args ?? {}), p_channel: currentChannel() } : args;
        return (Reflect.get(target, "rpc", receiver) as (...a: unknown[]) => unknown).call(target, fn, withArg, ...rest);
      };
    },
  });
}
