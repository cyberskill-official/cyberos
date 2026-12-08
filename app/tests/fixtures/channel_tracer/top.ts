// Hole (c): top-level code, a top-level destructuring and a second declarator.
import { db } from "./db";

db.rpc("planted_top_level");
export const { destructured } = { destructured: () => db.rpc("planted_destructuring") };
export const first = 1, second = () => db.rpc("planted_second_declarator");
