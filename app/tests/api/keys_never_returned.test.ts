// T-KEYS01-01 deciding evidence, "never returned" part (spec REQ-KEY-03, REQ-KEY-08; AC-KEY-03; plan §6 row KEY-03; ADR-010 point 3):
// no route or page reads the ciphertext column or calls the one function that returns it; only the key module (and, from
// T-KEYS01-05, the server sender) does, and the key module answers a slot's state and time only. Later key routes add their
// answers to the sweep below (T-KEYS01-02, -03, -06).
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const SRC = join(__dirname, "..", "..", "src");
const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
});
/** What only the key module and the sender may name: the column, the secret function and the in-memory decryption. */
const SECRET_READS = /\bciphertext\b|provider_key_secret|decryptForSend|\bunseal\b/;
const MAY_READ = ["domain/keys.ts", "domain/providers/"];

describe("no route, page or other module reads a key back (REQ-KEY-08)", () => {
  it("only the key module and the server sender name the ciphertext, the secret function or the decryption", () => {
    const readers = files(SRC).map((p) => relative(SRC, p)).filter((p) => SECRET_READS.test(readFileSync(join(SRC, p), "utf8")));
    expect(readers.filter((p) => !MAY_READ.some((m) => p.startsWith(m)))).toEqual([]);
    expect(readers).toContain("domain/keys.ts");
  });
  it("the key module's answers to routes carry state and time only (the types a route can return)", () => {
    const src = readFileSync(join(SRC, "domain", "keys.ts"), "utf8");
    for (const t of ["SaveKeyResult", "RemoveKeyResult"]) {
      const decl = new RegExp(`export type ${t} = ([^;]+);`).exec(src)?.[1] ?? "";
      expect(decl, t).not.toMatch(/ciphertext|nonce|key:/);
    }
  });
});
