// Hole (a): a nested type argument, and a first argument that is not a plain name.
import { call, db, make } from "./db";

export const nested = () => call<Array<{ a: Map<string, Array<number>> }>>(db, "planted_nested_generic");
export const firstArg = () => call<{ a: number }>(make(db), "planted_first_argument");
