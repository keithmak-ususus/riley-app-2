// Pure day summaries: what happened between two moments, for the Log tiles and the Diary. No DOM, storage or clock.
const byTime = (a, b) => a.at - b.at;

// Time asleep between `from` and `to`. A sleep that began earlier counts from `from`; one with no "Woke up" yet runs to `to`.
export function sleepIn(events, from, to) {
  let asleepSince = null, total = 0;
  for (const e of events.filter((x) => (x.type === "sleep" || x.type === "wake") && x.at < to).sort(byTime)) {
    const t = Math.max(from, e.at);
    if (e.type === "sleep") asleepSince ??= t;
    else if (asleepSince !== null) { total += t - asleepSince; asleepSince = null; }
  }
  return asleepSince === null ? total : total + Math.max(0, to - asleepSince);
}

// Counts between `from` (included) and `to` (not included). `wee` and `poo` include the ones indoors.
export function countsIn(events, from, to) {
  const evs = events.filter((e) => e.at >= from && e.at < to), n = (...t) => evs.filter((e) => t.includes(e.type)).length;
  const grams = (t) => evs.filter((e) => e.type === t).reduce((s, e) => s + (+e.grams || 0), 0);
  return { wee: n("wee", "acc_wee"), poo: n("poo", "acc_poo"), weeIn: n("acc_wee"), pooIn: n("acc_poo"), out: n("out"),
    play: n("play"), walk: n("walk"), meals: n("meal"), treats: n("treat"), mealGrams: grams("meal"), treatGrams: grams("treat"),
    sleepMs: sleepIn(events, from, to) };
}

// "45m", "2h", "11h 20m"
export function duration(ms) {
  const m = Math.floor(Math.max(0, ms) / 6e4), h = Math.floor(m / 60);
  return h ? `${h}h${m % 60 ? ` ${m % 60}m` : ""}` : `${m}m`;
}

// The Diary: one block per meal, holding everything up to the next meal. What came before the first meal gets its own block.
// `events` should reach back to the day before, so a sleep that crossed midnight is counted. Returns [{ id, title, meal, items, counts }].
const MEAL_NAMES = { 1: ["Meal"], 2: ["Breakfast", "Supper"], 3: ["Breakfast", "Lunch", "Supper"], 4: ["Breakfast", "Lunch", "Tea", "Supper"] };
export function mealName(i, mealsPerDay) { return (MEAL_NAMES[mealsPerDay] || [])[i] || `Meal ${i + 1}`; }
export function diaryBlocks({ events, from, to, mealsPerDay = 4 }) {
  const day = events.filter((e) => e.at >= from && e.at < to).sort(byTime), meals = day.filter((e) => e.type === "meal");
  const block = (id, title, meal, a, b) => ({ id, title, meal, items: day.filter((e) => e.at >= a && e.at < b), counts: countsIn(events, a, b) });
  const first = meals.length ? meals[0].at : to, out = [], early = block("early", meals.length ? "Before the first meal" : "No meals logged", null, from, first);
  if (early.items.length || early.counts.sleepMs) out.push(early);
  meals.forEach((m, i) => out.push(block(m.id || `meal${i}`, mealName(i, mealsPerDay), m, m.at, meals[i + 1]?.at ?? to)));
  return out;
}
