// Hole (d): two slashes inside a string are not a comment.
import { db } from "./db";

export const inString = () => [db.rpc("x // not a comment"), db.rpc("planted_after_string_slashes")];
