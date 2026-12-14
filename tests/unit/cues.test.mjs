import { test } from "node:test"; import assert from "node:assert/strict";
import { defaultCues, normalise, cuesOf, move, MAX_CUES } from "../../cues.js";
test("defaults are the trainer's four cues and use the dog's name", () => {
  const d = defaultCues("Milo");
  assert.deepEqual(d.map((c) => c.word), ["Outside", "Busy busy", "Good", "Milo"]);
  assert.match(d[0].when, /Milo/); assert.doesNotMatch(JSON.stringify(d), /Riley/);
});
test("shows the defaults until edited, then the saved list (even if empty)", () => {
  assert.equal(cuesOf({}, "Riley").length, 4);
  assert.equal(cuesOf({ cues: [] }, "Riley").length, 0);
  assert.deepEqual(cuesOf({ cues: [{ word: " Wait ", meaning: "Stay" }] }, "R"), [{ word: "Wait", gesture: "", meaning: "Stay", when: "" }]);
});
test("normalise drops blank words, trims, caps lengths and count", () => {
  assert.equal(normalise([{ word: "  " }, { word: "Sit", meaning: "x".repeat(500) }]).length, 1);
  assert.equal(normalise([{ word: "Sit", meaning: "x".repeat(500) }])[0].meaning.length, 120);
  assert.equal(normalise(Array.from({ length: 50 }, (_, i) => ({ word: "w" + i }))).length, MAX_CUES);
  assert.deepEqual(normalise("nope"), []);
});
test("move swaps neighbours and ignores the ends", () => {
  const l = [{ word: "a" }, { word: "b" }, { word: "c" }];
  assert.deepEqual(move(l, 1, -1).map((c) => c.word), ["b", "a", "c"]);
  assert.deepEqual(move(l, 0, -1), l); assert.deepEqual(move(l, 2, 1), l);
});
