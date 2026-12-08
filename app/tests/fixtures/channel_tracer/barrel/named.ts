import { db } from "../db";

export const named = () => db.rpc("planted_barrel_named");
