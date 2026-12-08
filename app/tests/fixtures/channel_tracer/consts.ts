// Hole (f): a function name held in a const of the same file, or of another file.
import { db } from "./db";
import { IMPORTED_NAME } from "./names";

const LOCAL_NAME = "planted_local_const";
export const byConst = () => [db.rpc(LOCAL_NAME), db.rpc(IMPORTED_NAME)];
