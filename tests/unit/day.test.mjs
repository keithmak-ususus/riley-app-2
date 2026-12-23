import test from "node:test";
import assert from "node:assert/strict";
import { sleepIn, countsIn, duration } from "../../day.js";

const H = 36e5, d0 = new Date(2026, 11, 23).getTime(), ev = (type, h, extra = {}) => ({ type, at: d0 + h * H, ...extra });

test("sleep since midnight includes a sleep that began the night before", () => {
  const evs = [ev("sleep", -2), ev("wake", 6), ev("sleep", 9), ev("wake", 10.5)];
  assert.equal(sleepIn(evs, d0, d0 + 12 * H), 7.5 * H);
});
test("a sleep still going counts up to now, and one after now does not count", () => {
  assert.equal(sleepIn([ev("sleep", 9)], d0, d0 + 10 * H), 1 * H);
  assert.equal(sleepIn([ev("sleep", 11)], d0, d0 + 10 * H), 0);
});
test("tapping twice does not double the sleep, and a lone wake counts nothing", () => {
  assert.equal(sleepIn([ev("sleep", 9), ev("sleep", 9.5), ev("wake", 10), ev("wake", 10.5)], d0, d0 + 12 * H), 1 * H);
  assert.equal(sleepIn([ev("wake", 7)], d0, d0 + 12 * H), 0);
});
test("order of the entries does not matter", () =>
  assert.equal(sleepIn([ev("wake", 10), ev("sleep", 9)], d0, d0 + 12 * H), 1 * H));
test("counts include indoor wees and poos, and ignore other days", () => {
  const c = countsIn([ev("wee", 7), ev("acc_wee", 8), ev("poo", 9), ev("wee", -1), ev("wee", 24), ev("meal", 7, { grams: 60 }), ev("treat", 8, { grams: 5 })], d0, d0 + 24 * H);
  assert.deepEqual([c.wee, c.weeIn, c.poo, c.pooIn, c.meals, c.mealGrams, c.treatGrams], [2, 1, 1, 0, 1, 60, 5]);
});
test("durations read simply", () => assert.deepEqual([0, 45 * 6e4, 2 * H, 11 * H + 20 * 6e4].map(duration), ["0m", "45m", "2h", "11h 20m"]));
