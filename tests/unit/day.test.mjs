import test from "node:test";
import assert from "node:assert/strict";
import { sleepIn, countsIn, duration, diaryBlocks, notesIn, recentRepeat } from "../../day.js";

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

const day = (events) => diaryBlocks({ events, from: d0, to: d0 + 24 * H });
test("diary: a block per meal, holding what happened until the next one", () => {
  const b = day([ev("sleep", -2), ev("wake", 6), ev("wee", 6.5), ev("meal", 7, { id: "m1", grams: 60 }), ev("poo", 7.3), ev("sleep", 8), ev("wake", 10), ev("meal", 11, { id: "m2" }), ev("play", 12)]);
  assert.deepEqual(b.map((x) => x.title), ["Before the first meal", "Meal 1", "Meal 2"]);
  assert.deepEqual([b[0].counts.wee, b[0].counts.sleepMs, b[1].counts.poo, b[1].counts.sleepMs, b[2].counts.play], [1, 6 * H, 1, 2 * H, 1]);
  assert.equal(b[1].meal.id, "m1");
});
test("diary: every entry of the day is in exactly one block, and sleep adds up across them", () => {
  const evs = [ev("sleep", -1), ev("wake", 6), ev("meal", 7), ev("sleep", 10), ev("meal", 11), ev("wake", 12), ev("acc_poo", 13), ev("wee", 23.9)], b = day(evs);
  assert.equal(b.flatMap((x) => x.items).length, 7);
  assert.equal(b.reduce((s, x) => s + x.counts.sleepMs, 0), sleepIn(evs, d0, d0 + 24 * H));
});
test("diary: no meals, extra meals and an empty day", () => {
  assert.deepEqual(day([ev("wee", 9)]).map((x) => x.title), ["No meals logged"]);
  assert.deepEqual(day([7, 9, 11, 13, 15].map((h) => ev("meal", h))).map((x) => x.title), ["Meal 1", "Meal 2", "Meal 3", "Meal 4", "Meal 5"]);
  assert.deepEqual(day([]), []);
});

test("repeat: same kind within 10 minutes either side, closest first", () => {
  const evs = [ev("wee", 9, { id: "a" }), ev("wee", 9.1, { id: "b" }), ev("poo", 9.15)], m = H / 60;
  assert.equal(recentRepeat(evs, "wee", d0 + 9.15 * H)?.id, "b");
  assert.equal(recentRepeat(evs, "wee", d0 + 9 * H - 10 * m)?.id, "a");
  assert.equal(recentRepeat(evs, "wee", d0 + 9.1 * H + 11 * m), null);
  assert.equal(recentRepeat(evs, "acc_wee", d0 + 9.1 * H), null);
});
test("repeat: nap and woke up count as the same button", () =>
  assert.equal(recentRepeat([ev("sleep", 9, { id: "s" })], "wake", d0 + 9.05 * H)?.id, "s"));
test("repeat: treats only when someone else logged one", () => {
  const evs = [ev("treat", 9, { by: "Alex" })];
  assert.equal(recentRepeat(evs, "treat", d0 + 9.05 * H, "Alex"), null);
  assert.ok(recentRepeat(evs, "treat", d0 + 9.05 * H, "Sam"));
});
test("notes of the day are listed on their own, never in the diary blocks or counts", () => {
  const evs = [ev("meal", 7), ev("note", 12, { note: "Met the postman" }), ev("note", 25, { note: "Tomorrow" }), ev("note", 9, { note: "" })];
  assert.deepEqual(notesIn(evs, d0, d0 + 24 * H).map((e) => e.note), ["Met the postman"]);
  assert.deepEqual(diaryBlocks({ events: evs, from: d0, to: d0 + 24 * H }).flatMap((b) => b.items.map((e) => e.type)), ["meal"]);
});
