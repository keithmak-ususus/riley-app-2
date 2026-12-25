import test from "node:test";
import assert from "node:assert/strict";
import { claudeSummary, clean, shareFrom } from "../../share.js";

const now = new Date(2026, 11, 23, 14).getTime(), at = (ago, h, m = 0) => new Date(2026, 11, 23 - ago, h, m).getTime();
const base = { now, name: "Pup", dob: new Date(2026, 9, 19).getTime(), arrival: 0, size: "large", weights: [], mealsPerDay: 4, dailyGrams: 240, treatGrams: 20,
  wakeTime: "06:30", bedtime: "22:00", weeIntervalMin: 60, cues: [{ word: "Outside", meaning: "Toilet spot" }], treatments: [{ label: "Worming", every: 28 }], health: [], training: [],
  events: [], labels: { wee: "Wee outside", poo: "Poo outside", meal: "Meal", sleep: "Fell asleep", wake: "Woke up" }, detail: (e) => e.note || "", hide: [] };
const run = (o) => claudeSummary({ ...base, ...o });

test("share: covers 14 days, today included, and leaves out older ones", () => {
  assert.equal(shareFrom(now), at(13, 0));
  const s = run({ events: [{ type: "wee", at: at(14, 23) }, { type: "wee", at: at(13, 9) }, { type: "meal", at: at(0, 7), grams: 55 }] });
  assert.equal(s.match(/^### /gm).length, 14);
  assert.ok(s.includes("### Thu 10 Dec") && !s.includes("### Wed 9 Dec"));
  assert.ok(s.includes("(today so far)") && s.includes("07:00 meal 55 g"));
});
test("share: a sleep that crossed midnight counts from midnight", () =>
  assert.match(run({ events: [{ type: "sleep", at: at(1, 22) }, { type: "wake", at: at(0, 6) }] }), /today so far\)\nTotals: .*6h asleep/));
test("share: names, known private details, long numbers and emails are stripped from notes", () => {
  const hide = [["Alex", "Owner 1"], ["Park Vets", "[vet removed]"], ["AB/12-3", "[insurance removed]"]];
  const s = run({ hide, events: [{ type: "poo", at: at(0, 8), note: "ALEX rang park vets 020 7946 0000" }],
    training: [{ skill: "log", what: "sit with Alex's sister, policy AB/12-3, a@b.co", at: at(1, 9) }], health: [{ kind: "Jab", title: "Park Vets, chip 977200000123456", due: "2026-12-30" }] });
  assert.ok(!/alex|park vets|7946|AB\/12|a@b|97720/i.test(s), s);
  assert.ok(s.includes("Owner 1's sister") && s.includes("Wed") && s.includes("30 Dec 2026"));
});
test("share: ordinary words and dates in notes survive", () =>
  assert.equal(clean("Alexander ate 60 g on 2026-12-19", [["Alex", "Owner 1"], ["", "x"]]), "Alexander ate 60 g on 2026-12-19"));
test("share: an empty log still reads properly", () => {
  const s = run({}); assert.ok(s.includes("Nothing logged yet") && !/undefined|NaN|null|Invalid/.test(s), s);
});
test("share: notes of the day get their own cleaned line, not a log entry", () => {
  const s = run({ hide: [["Alex", "Owner 1"]], events: [{ type: "note", at: at(1, 12), note: "Alex met\nthe postman" }] });
  assert.ok(s.includes("Note: Owner 1 met the postman\nNothing logged") && !/12:00 note/.test(s), s);
});
