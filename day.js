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
export function diaryBlocks({ events, from, to }) {
  const day = events.filter((e) => e.at >= from && e.at < to && e.type !== "note").sort(byTime), meals = day.filter((e) => e.type === "meal");
  const block = (id, title, meal, a, b) => ({ id, title, meal, items: day.filter((e) => e.at >= a && e.at < b), counts: countsIn(events, a, b) });
  const first = meals.length ? meals[0].at : to, out = [], early = block("early", meals.length ? "Before the first meal" : "No meals logged", null, from, first);
  if (early.items.length || early.counts.sleepMs) out.push(early);
  meals.forEach((m, i) => out.push(block(m.id || `meal${i}`, `Meal ${i + 1}`, m, m.at, meals[i + 1]?.at ?? to)));
  return out;
}

// Notes of the day (events of type "note"), in the order they were written. They are not log entries, so nothing else counts or lists them.
export const notesIn = (events, from, to) => events.filter((e) => e.type === "note" && e.note && e.at >= from && e.at < to).sort(byTime);

// The entry this one may be repeating: the closest one of the same kind within 10 minutes either side, or null.
// Nap and Woke up share a button that flips after the first tap, so they count as the same. Several treats in a row
// are normal in training, so a treat only counts when someone else (not `by`) logged it.
export const REPEAT_MS = 10 * 6e4;
export function recentRepeat(events, type, at, by) {
  const same = type === "sleep" || type === "wake" ? ["sleep", "wake"] : [type], gap = (e) => Math.abs(e.at - at);
  return events.filter((e) => same.includes(e.type) && gap(e) <= REPEAT_MS && (type !== "treat" || e.by !== by)).sort((a, b) => gap(a) - gap(b))[0] || null;
}
