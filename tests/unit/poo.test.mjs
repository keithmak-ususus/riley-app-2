import { test } from "node:test"; import assert from "node:assert/strict";
import { pooDiary } from "../../poo.js";
const H = 36e5, DAY = 864e5;
const now = new Date(2026, 11, 10, 20, 0).getTime();
const at = (d, h, m = 0) => new Date(2026, 11, 10 - d, h, m).getTime();
const poo = (d, h, extra = {}) => ({ type: "poo", at: at(d, h), ...extra });

test("groups poos by day, newest first, and always shows today", () => {
  const r = pooDiary([poo(1, 8), poo(1, 12), { type: "acc_poo", at: at(2, 9) }, { type: "wee", at: at(0, 7) }], now);
  assert.deepEqual(r.days.map((d) => d.entries.length), [0, 2, 1]);
  assert.equal(r.days[1].entries[0].at, at(1, 12));
});
test("pattern: average per day, indoors count, usual hours", () => {
  const ev = [poo(0, 7), poo(1, 7), poo(2, 8), poo(3, 13), poo(4, 13), poo(5, 18), { type: "acc_poo", at: at(6, 7) }];
  const r = pooDiary(ev, now);
  assert.equal(r.total, 7); assert.equal(r.perDay, 1); assert.equal(r.indoors, 1);
  assert.deepEqual(r.usual, [7, 13]);   // 7 (×3, with 8 adjacent) and 13 (×2); 18 appears once
});
test("per-day average uses the days since logging began", () => {
  const r = pooDiary([poo(1, 8), poo(0, 9), poo(0, 14)], now);
  assert.equal(r.perDay, 1.5);
});
test("flags loose or watery three times in 24 h, in cautious wording", () => {
  const ev = [poo(0, 6, { shape: "loose" }), poo(0, 10, { shape: "watery" }), poo(0, 14, { shape: "loose" })];
  const f = pooDiary(ev, now).flags[0];
  assert.equal(f.id, "runny"); assert.match(f.text, /asking your vet/); assert.doesNotMatch(f.text, /diagnos|infection|parvo/i);
  assert.equal(pooDiary(ev.slice(0, 2), now).flags.length, 0);
});
test("flags a red or pale poo", () => {
  assert.equal(pooDiary([poo(0, 9, { colour: "red" })], now).flags[0].id, "colour");
  assert.equal(pooDiary([poo(0, 9, { colour: "usual" })], now).flags.length, 0);
});
test("flags no poo in 24 h only when other things were logged", () => {
  assert.equal(pooDiary([poo(2, 9), { type: "wee", at: at(0, 9) }], now).flags[0].id, "none");
  assert.equal(pooDiary([], now).flags.length, 0);
  assert.equal(pooDiary([poo(2, 9)], now).flags.length, 0);
});
