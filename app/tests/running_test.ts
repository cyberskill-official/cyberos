// Which test makes a call. Vitest does not stop a test at its time limit: the body goes on while the next test runs. On staging such
// a body used the next test's connection, role and signed-in person, and one time-out made more failures (staging-suite-0239-tests).
// The harness asks live() before each use of what the tests share, so a test after its time limit is refused there.
import { AsyncLocalStorage } from "node:async_hooks";
// vitest's own dependency, at the version that vitest pins. "vitest/suite" gives the same two functions with a warning in each file, and
// TestRunner.setTestFn of vitest 4.1.12 only reads
import { getFn, setFn } from "@vitest/runner";
import { beforeEach } from "vitest";

export type Caller = { signal?: AbortSignal };
const outside: Caller = {};   // a hook, or a call while the file loads
const body = new AsyncLocalStorage<Caller>();

// only the body gets the mark: a hook that cleans up after a time-out is not refused
beforeEach(({ task, signal }) => { const fn = getFn(task); setFn(task, () => body.run({ signal }, fn)); });

/** The test whose body made this call, or one common value for every other call. */
export const caller = (): Caller => body.getStore() ?? outside;
export const late = (c: Caller): boolean => !!c.signal?.aborted;
/** The caller, or an error when it is a test after its time limit. */
export function live(): Caller {
  const c = caller();
  if (late(c)) throw new Error("this test reached its time limit: it does not use what the tests share any more");
  return c;
}
