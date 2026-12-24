import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const read = (f) => readFileSync(new URL("../../" + f, import.meta.url)), sw = read("sw.js").toString();
const shell = Object.fromEntries([...sw.matchAll(/^ {2}"([^"]+)": "([0-9a-f]{16})",$/gm)].map((m) => [m[1], m[2]]));

test("sw: every kept file matches its hash (run scripts/stamp-version.sh if not)", () => {
  assert.ok(Object.keys(shell).length > 10);
  for (const [f, h] of Object.entries(shell)) assert.equal(createHash("sha256").update(read(f)).digest("hex").slice(0, 16), h, f);
});
test("sw: every module the app imports is kept, so it opens without signal", () => {
  const seen = new Set(), visit = (f) => {
    if (seen.has(f)) return; seen.add(f);
    for (const m of read(f).toString().matchAll(/from "\.\/([\w-]+\.js)(?:\?[^"]*)?"/g)) visit(m[1]);
  };
  visit("app.js"); for (const f of seen) assert.ok(shell[f], `${f} is missing from the list in scripts/stamp-version.sh`);
});
test("sw: the Firebase version matches store.js", () =>
  assert.equal(sw.match(/FIREBASE = "([\d.]+)"/)[1], read("store.js").toString().match(/const V = "([\d.]+)"/)[1]));
