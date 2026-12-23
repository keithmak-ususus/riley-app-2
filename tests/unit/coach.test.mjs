import test from "node:test";
import assert from "node:assert/strict";
import { coach } from "../../coach.js";

const DAY = 864e5, now = new Date(2026, 11, 23, 10).getTime();
const gapTip = (weeks, worming) => coach({
  now, name: "Pup", dob: now - weeks * 7 * DAY, arrival: 0, mealsPerDay: 4, weeIntervalMin: 60,
  events: [], treatments: [], training: [], health: [], weights: [], photos: [], dismissed: {}, intervals: { worming, flea: 30 },
}).some((t) => t.id.startsWith("health-worm-gap"));

test("4 weeks counts as monthly worming from 12 weeks old", () => {
  for (const d of [28, 30, 31]) assert.equal(gapTip(16, d), false, `${d} days`);
  assert.equal(gapTip(16, 14), true);
  assert.equal(gapTip(16, 91), true);
});
test("under 12 weeks the usual gap is 2 weeks", () => {
  assert.equal(gapTip(9, 14), false);
  assert.equal(gapTip(9, 28), true);
});
