import test from "node:test";
import assert from "node:assert/strict";
import { dayPlan, stageFor, shape, STAGES, toTemplate, spreadTimes, withCount, withStart, snap } from "../../routine.js";

const dob = new Date(2026, 9, 27).getTime(), WEEK = 7 * 864e5, MIN = 6e4;
const day = (weeks, extra = {}) => {
  const now = new Date(dob + weeks * WEEK); now.setHours(12, 0, 0, 0);
  return { now: now.getTime(), dob, wake: "06:30", bed: "22:00", mealsPerDay: weeks < 16 ? 4 : weeks < 26 ? 3 : 2, weeIntervalMin: 60, events: [], ...extra };
};
const t = (c, h, m = 0) => { const d = new Date(c.now); d.setHours(h, m, 0, 0); return d.getTime(); };
const of = (p, kind) => p.blocks.filter((b) => b.kind === kind);

test("age picks the stage; under 8 weeks uses the first", () => {
  assert.equal(stageFor(5).id, "8-12w");
  assert.equal(stageFor(8).id, "8-12w");
  assert.equal(stageFor(12).id, "12-16w");
  assert.equal(stageFor(20).id, "4-6m");
  assert.equal(stageFor(30).id, "6m+");
  assert.equal(stageFor(80).id, "6m+");
});

test("awake windows grow and naps shorten as he gets older", () => {
  const plans = [8, 13, 20, 30].map((w) => dayPlan(day(w)));
  for (let i = 1; i < plans.length; i++) assert.ok(plans[i].awakeMins > plans[i - 1].awakeMins, `awake ${i}`);
  assert.ok(plans[3].napMins < plans[1].napMins);
  assert.ok(of(plans[0], "nap").length > of(plans[3], "nap").length, "fewer naps when older");
  assert.ok(plans[0].sleepHours > plans[3].sleepHours);
});

test("awake windows stay inside each stage's band", () => {
  for (const s of STAGES) {
    const sh = shape(s, 930);
    assert.ok(sh.awakeMins >= s.awake[0] && sh.awakeMins <= s.awake[1], s.id);
  }
});

test("plans the number of meals set, each followed by a trip out 15 minutes later", () => {
  for (const w of [9, 14, 20, 30]) {
    const c = day(w), p = dayPlan(c);
    assert.equal(of(p, "meal").length, c.mealsPerDay, `meals at ${w}w`);
    for (const m of of(p, "meal")) assert.ok(p.blocks.some((b) => b.kind === "out" && Math.abs(b.at - (m.at + 15 * MIN)) <= 1 * MIN), "out after meal");
  }
});

test("no exercise within 30 minutes after a meal", () => {
  for (const w of [9, 14, 20, 30]) {
    const p = dayPlan(day(w, { walksFrom: 0 }));
    for (const m of of(p, "meal")) for (const e of p.blocks.filter((b) => ["train", "play", "walk"].includes(b.kind)))
      assert.ok(!(e.at >= m.at && e.at < m.at + 30 * MIN), `exercise ${new Date(e.at).toTimeString().slice(0, 5)} after meal`);
  }
});

test("out at least every weeIntervalMin while awake", () => {
  const p = dayPlan(day(30)), outs = of(p, "out").map((b) => b.at);
  const naps = of(p, "nap");
  for (let i = 1; i < outs.length; i++) {
    const asleep = naps.some((n) => n.at >= outs[i - 1] && n.until <= outs[i] + 1);
    if (!asleep) assert.ok(outs[i] - outs[i - 1] <= 70 * MIN, "gap too long");
  }
});

test("last trip 30 minutes before bed, then Bed at bedtime", () => {
  const c = day(10), p = dayPlan(c);
  assert.ok(p.blocks.some((b) => b.kind === "out" && b.at === t(c, 21, 30)));
  assert.ok(p.blocks.some((b) => b.kind === "bed" && b.at === t(c, 22)));
  assert.match(of(p, "bed")[0].hint, /2 night trips/);
});

test("a late wake-up shifts the day", () => {
  const c = day(10), planned = dayPlan(c);
  const late = dayPlan(day(10, { events: [{ type: "wake", at: t(c, 8, 0) }] }));
  assert.equal(planned.blocks[0].at, t(c, 6, 30));
  assert.equal(late.blocks[0].at, t(c, 8, 0));
});

test("a nap that starts late pushes the next awake time later and only plans the meals left", () => {
  const c = day(10), planned = dayPlan(c);
  const events = [{ type: "wake", at: t(c, 6, 30) }, { type: "meal", at: t(c, 6, 40) }, { type: "sleep", at: t(c, 9, 0) }];
  const p = dayPlan({ ...c, events });
  const nap = p.blocks.find((b) => b.kind === "nap" && b.at === t(c, 9, 0));
  assert.ok(nap, "nap logged at 09:00 is in the plan");
  assert.equal(of(p, "meal").filter((m) => m.at > t(c, 9, 0)).length, 3, "three meals still to come");
  const plannedNext = planned.blocks.find((b) => b.kind === "out" && b.at > t(c, 9, 0) && b.title !== "Out, then settle");
  const after = p.blocks.find((b) => b.at >= nap.until);
  assert.equal(after.at, nap.until);
  assert.ok(after.at !== plannedNext.at);
});

test("done marks come from the log", () => {
  const c = day(10), events = [{ type: "wake", at: t(c, 6, 30) }, { type: "wee", at: t(c, 6, 32) }, { type: "meal", at: t(c, 6, 40) }];
  const p = dayPlan({ ...c, events });
  assert.equal(p.blocks[0].done, true);
  assert.equal(of(p, "meal")[0].done, true);
  assert.equal(of(p, "meal")[1].done, false);
});

test("walks only appear once the vet date has passed, sized by age", () => {
  assert.equal(of(dayPlan(day(20)), "walk").length, 0);
  const w = of(dayPlan(day(20, { walksFrom: new Date(2026, 0, 1).getTime() })), "walk");
  assert.ok(w.length >= 1 && w.length <= 2);
  assert.match(w[0].title, /about \d+ min/);
});

test("wording stays kind", () => {
  const text = JSON.stringify([8, 13, 20, 30].map((w) => dayPlan(day(w)).blocks));
  assert.doesNotMatch(text, /\b(bad|naughty|no!|punish)\b/i);
});

test("a tick made early still counts, and a block remembers its entry", () => {
  const c = day(10), planned = dayPlan(c), meal = planned.blocks.filter((b) => b.kind === "meal")[1];
  const events = [{ id: "m1", type: "meal", at: meal.at - 60 * MIN }];
  const p = dayPlan({ ...c, events });
  const hit = p.blocks.filter((b) => b.kind === "meal").find((b) => b.done);
  assert.ok(hit, "an early meal is matched to a meal block");
  assert.equal(hit.eventId, "m1");
  assert.equal(p.blocks.filter((b) => b.kind === "meal" && b.done).length, 1, "one entry ticks one block");
});

test("each logged entry ticks only one block, nearest first", () => {
  const c = day(10), out = dayPlan(c).blocks.filter((b) => b.kind === "out");
  const events = [{ id: "a", type: "wee", at: out[1].at }, { id: "b", type: "poo", at: out[1].at + 5 * MIN }];
  const done = dayPlan({ ...c, events }).blocks.filter((b) => b.kind === "out" && b.done);
  assert.equal(done.length, 2);
  assert.deepEqual(done.map((b) => b.eventId).sort(), ["a", "b"]);
});

test("your own times replace the suggested day", () => {
  const c = day(10), custom = [
    { id: "a", at: "07:15", kind: "out", title: "Out for a wee" }, { id: "b", at: "07:30", kind: "meal", title: "Breakfast" },
    { id: "c", at: "13:00", kind: "meal", title: "Lunch" }, { id: "d", at: "22:30", kind: "bed", title: "Bed" }];
  const p = dayPlan({ ...c, custom });
  assert.equal(p.custom, true);
  assert.deepEqual(p.blocks.map((b) => b.id), ["a", "b", "c", "d"]);
  assert.equal(p.blocks[0].at, t(c, 7, 15));
  assert.equal(p.blocks[1].title, "Breakfast");
  assert.equal(p.blocks.filter((b) => b.kind === "meal").length, 2, "meals follow your list, not the age band");
  assert.ok(p.blocks[0].hint.includes("Busy busy"), "default hint for a kind");
});

test("your own times don't shift when the log differs, but ticks still match", () => {
  const c = day(10), custom = [{ id: "m1", at: "07:00", kind: "meal", title: "Breakfast" }, { id: "m2", at: "12:00", kind: "meal", title: "Lunch" }];
  const p = dayPlan({ ...c, custom, events: [{ id: "e1", type: "meal", at: t(c, 7, 40) }, { type: "sleep", at: t(c, 9, 0) }] });
  assert.equal(p.blocks[1].at, t(c, 12, 0), "not re-planned");
  assert.equal(p.blocks[0].done, true);
  assert.equal(p.blocks[0].eventId, "e1");
  assert.equal(p.blocks[1].done, false);
});

test("an empty list means the suggested day, and a plan can be copied into a template", () => {
  const c = day(10);
  assert.equal(dayPlan({ ...c, custom: [] }).custom, false);
  const tpl = toTemplate(dayPlan(c).blocks);
  assert.ok(tpl.length > 5 && /^\d\d:\d\d$/.test(tpl[0].at));
  const again = dayPlan({ ...c, custom: tpl });
  assert.equal(again.blocks.length, tpl.length);
  assert.equal(again.blocks[0].at, dayPlan(c).blocks[0].at);
});

test("editor: times for n items are spread between the start of the day and bed", () => {
  assert.deepEqual(spreadTimes("meal", 4, "07:00", "22:00"), ["07:20", "11:10", "15:10", "19:00"]);
  assert.deepEqual(spreadTimes("meal", 1, "07:00", "22:00"), ["07:20"]);
  assert.deepEqual(spreadTimes("bed", 1, "07:00", "22:30"), ["22:30"]); assert.deepEqual(spreadTimes("walk", 0, "07:00", "22:00"), []);
  const out = spreadTimes("out", 12, "06:30", "22:00"); assert.equal(out.length, 12); assert.equal(out[11], "21:30");
  const play = spreadTimes("play", 3, "07:00", "22:00"); assert.ok(play[0] > "07:00" && play[2] < "22:00");
});

test("editor: changing how many re-spaces that type only, keeps ids, and 0 hides it", () => {
  let l = [{ id: "m1", at: "07:00", kind: "meal", title: "Breakfast", hint: "" }, { id: "p1", at: "09:00", kind: "play", title: "Play", hint: "" }, { id: "b", at: "22:00", kind: "bed", title: "Bed", hint: "" }];
  l = withCount(l, "meal", 3, "07:00", "22:00");
  assert.equal(l.filter((x) => x.kind === "meal").length, 3); assert.equal(l.find((x) => x.id === "m1").title, "Breakfast");
  assert.equal(l.find((x) => x.id === "p1").at, "09:00");
  assert.equal(withCount(l, "play", 0, "07:00", "22:00").some((x) => x.kind === "play"), false);
  assert.equal(withCount([], "walk", 2, "07:00", "22:00").length, 2);
});

test("editor: a new start moves the day with it but not bedtime", () => {
  const l = [{ id: "a", at: "07:00", kind: "meal", title: "Meal", hint: "" }, { id: "b", at: "22:00", kind: "bed", title: "Bed", hint: "" }];
  const m = withStart(l, "06:30", "07:30", "22:00");
  assert.equal(m.find((x) => x.id === "a").at, "08:00"); assert.equal(m.find((x) => x.id === "b").at, "22:00");
  assert.ok(withStart(l, "06:30", "00:00", "22:00").find((x) => x.id === "a").at >= "00:00");
});

test("meals are spread through the day, never bunched, at every age", () => {
  for (const weeks of [8, 10, 14, 20, 30]) {
    const c = day(weeks), m = of(dayPlan(c), "meal").map((b) => b.at);
    assert.equal(m.length, c.mealsPerDay, `${weeks} w: number of meals`);
    for (let i = 1; i < m.length; i++) {
      const even = (m[m.length - 1] - m[0]) / (m.length - 1);   // what perfectly even spacing would give
      assert.ok(m[i] - m[i - 1] >= 2.5 * 60 * MIN, `${weeks} w: meals at least 2.5 h apart`);
      assert.ok(m[i] - m[i - 1] <= even + 75 * MIN, `${weeks} w: gap ${(m[i] - m[i - 1]) / 36e5} h is more than 75 min off even`);
    }
    assert.ok(m[0] <= t(c, 8), "first meal soon after waking"); assert.ok(m[m.length - 1] <= t(c, 19, 30), "last meal at least 2.5 h before bed");
  }
});

test("re-planning after a nap or wake never adds meals beyond the daily number", () => {
  const c = day(9), n = c.mealsPerDay;
  for (const [h, evs] of [[13, [{ type: "sleep", at: t(c, 13) }]], [16, [{ type: "meal", at: t(c, 7) }, { type: "wake", at: t(c, 16) }]],
    [11, [{ type: "wake", at: t(c, 11) }]], [10, [{ type: "meal", at: t(c, 7) }, { type: "meal", at: t(c, 9, 30) }, { type: "sleep", at: t(c, 10) }]]]) {
    const p = dayPlan({ ...c, now: t(c, h, 5), events: evs });
    assert.ok(of(p, "meal").length <= n, `at ${h}:05 plan has ${of(p, "meal").length} meals, more than ${n}`);
    assert.ok(of(p, "bed").length === 1, "still ends with Bed");
  }
});

test("naps never run into bedtime", () => {
  const c = day(9), p = dayPlan(c), bed = t(c, 22);
  for (const n of of(p, "nap")) assert.ok(n.at <= bed - 45 * MIN, "last nap ends well before bed");
});

test("editor: every time is on a 10-minute block", () => {
  const ok = (hm) => /^\d\d:\d0$/.test(hm), c = day(9);
  assert.ok(toTemplate(dayPlan(c).blocks).every((x) => ok(x.at)), "template from the suggested day");
  for (const k of ["out", "meal", "nap", "train", "play", "walk", "bed"]) for (const n of [1, 3, 7, 12]) assert.ok(spreadTimes(k, n, "06:37", "21:54").every(ok), `${k} x${n}`);
  assert.ok(withStart([{ id: "a", at: "07:10", kind: "meal", title: "Meal", hint: "" }], "06:30", "06:50", "22:00").every((x) => ok(x.at)));
  assert.equal(snap("10:52"), "10:50"); assert.equal(snap("10:55"), "11:00"); assert.equal(snap("23:58"), "23:50");
});
