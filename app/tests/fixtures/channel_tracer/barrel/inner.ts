import { db } from "../db";

export const barrelled = () => db.rpc("planted_barrel_star");
