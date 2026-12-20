import test from "node:test";
import assert from "node:assert/strict";
import { foodPlan, cleanTreat, treatGramsOf, cleanLimit } from "../../food.js";

const now = new Date(2026, 11, 14, 15, 0).getTime(), at = (h) => new Date(2026, 11, 14, h).getTime();
const base = { dailyGrams: 300, treatGrams: 30, mealsPerDay: 3, now };

test("limit splits into meals and treats", () => {
  const f = foodPlan({ ...base, events: [] });
  assert.equal(f.treatBudget, 30); assert.equal(f.mealBudget, 270); assert.equal(f.portion, 90); assert.equal(f.left, 300);
});
test("only today's meals and treats count towards what is left", () => {
  const f = foodPlan({ ...base, events: [
    { type: "meal", at: at(7), grams: 90 }, { type: "meal", at: at(12), grams: 80 }, { type: "treat", at: at(13), grams: 10 },
    { type: "meal", at: at(7) - 864e5, grams: 90 }, { type: "wee", at: at(8) } ] });
  assert.equal(f.meals, 170); assert.equal(f.treats, 10); assert.equal(f.left, 120);
  assert.equal(f.mealsLeft, 100); assert.equal(f.treatsLeft, 20); assert.equal(f.over, 0);
});
test("going over the limit is reported, left stops at zero", () => {
  const f = foodPlan({ ...base, events: [{ type: "meal", at: at(8), grams: 310 }] });
  assert.equal(f.left, 0); assert.equal(f.over, 10); assert.equal(f.share, 1);
});
test("no limit set gives zeros and no portion", () => {
  const f = foodPlan({ dailyGrams: 0, treatGrams: 30, mealsPerDay: 4, events: [{ type: "meal", at: at(8), grams: 50 }], now });
  assert.equal(f.limit, 0); assert.equal(f.portion, 0); assert.equal(f.over, 0); assert.equal(f.eaten, 50);
});
test("zero treat share leaves the whole limit for meals; values are clamped", () => {
  assert.equal(foodPlan({ ...base, treatGrams: 0, events: [] }).portion, 100);
  assert.equal(cleanTreat(500, 300), 150); assert.equal(cleanTreat(-3, 300), 0); assert.equal(cleanTreat(20, 0), 0); assert.equal(cleanLimit(5000), 2000); assert.equal(cleanLimit("x"), 0);
});

test("treats are set in grams; an old percentage is converted until grams are set", () => {
  assert.equal(treatGramsOf({ dailyGrams: 300, treatGrams: 25 }), 25);
  assert.equal(treatGramsOf({ dailyGrams: 300, treatPct: 10 }), 30);
  assert.equal(treatGramsOf({ dailyGrams: 300, treatGrams: 0, treatPct: 10 }), 0);   // grams win, even zero
  assert.equal(treatGramsOf({ dailyGrams: 300 }), 0);
  const f = foodPlan({ dailyGrams: 300, treatGrams: 40, mealsPerDay: 4, events: [], now });
  assert.equal(f.treatBudget, 40); assert.equal(f.mealBudget, 260); assert.equal(f.portion, 65);
});
