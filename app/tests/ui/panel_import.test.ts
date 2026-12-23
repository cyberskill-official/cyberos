// PR #361 review: ui/Shell.tsx reads the installation's configuration on the server. A client component that imports from it puts
// that module into the browser's bundle, so the parts that client components use are in ui/Panel.tsx.
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const SRC = join(__dirname, "../../src");
describe("no client component imports ui/Shell", () => {
  it("each file that starts with \"use client\" takes the panel from ui/Panel", () => {
    const client = readdirSync(SRC, { recursive: true }).map(String).filter((f) => f.endsWith(".tsx") && /^"use client"/.test(readFileSync(join(SRC, f), "utf8")));
    expect(client.length).toBeGreaterThan(20);
    expect(client.filter((f) => /from "(?:@\/ui|\.)\/Shell"/.test(readFileSync(join(SRC, f), "utf8")))).toEqual([]);
    expect(readFileSync(join(SRC, "ui/Panel.tsx"), "utf8")).not.toContain("config/installation");
  });
});
