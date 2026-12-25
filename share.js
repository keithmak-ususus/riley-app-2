// Pure: writes the "Share with Claude" summary, plain text for a chat. No DOM, storage or clock.
// It is built from an allow-list: insurance, vet plan, vet details, microchip, phones, addresses and photos are never passed in as content.
// `hide` holds strings that must not appear even if somebody typed them into a note ([text, replacement]).
import { countsIn, duration, notesIn } from "./day.js?v=ad80d7a5";

export const SHARE_DAYS = 14;
const DAY = 864e5, p2 = (n) => String(n).padStart(2, "0");
const start = (ms, shift = 0) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + shift).getTime(); };
export const shareFrom = (now) => start(now, 1 - SHARE_DAYS);   // midnight of the first day covered
const hm = (ms) => { const d = new Date(ms); return `${p2(d.getHours())}:${p2(d.getMinutes())}`; };
const fmt = (ms, o = { weekday: "short", day: "numeric", month: "short" }) => new Date(ms).toLocaleDateString("en-GB", o);
const full = (ms) => fmt(ms, { day: "numeric", month: "short", year: "numeric" });
const n = (count, one, many = one + "s") => `${count} ${count === 1 ? one : many}`;

// Free text: swap the known private strings, then anything that looks like a long number (phone, chip) or an email.
export function clean(text, hide = []) {
  let s = String(text ?? "").replace(/\s+/g, " ").trim();
  for (const [what, to] of hide.filter(([w]) => String(w ?? "").trim().length > 1).sort((a, b) => b[0].length - a[0].length)) {
    const safe = String(what).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
    s = s.replace(new RegExp(`(?<![\\p{L}\\p{N}])${safe}(?![\\p{L}\\p{N}])`, "giu"), to);
  }
  return s.replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "[email removed]")
    .replace(/\+?\d[\d ()-]{7,}\d/g, (m) => (m.replace(/\D/g, "").length >= 9 ? "[number removed]" : m));
}

export function claudeSummary(c) {
  const { now, name } = c, t = (v) => clean(v, c.hide), out = [], add = (...l) => out.push(...l), from = shareFrom(now);
  const weeks = Math.floor((now - c.dob) / (7 * DAY));

  add(`# ${name}'s puppy log`, "", `Written ${full(now)} at ${hm(now)} by our puppy log app. Two owners look after ${name}. Please use this as background when we ask about ${name}.`,
    `Entries are logged by hand, so some may be missing. Food and health answers should be general guidance: our vet's advice always wins.`, "");

  add(`## About ${name}`, `- Born ${full(c.dob)}, ${n(weeks, "week")} old`);
  if (c.arrival) add(`- ${c.arrival > now ? "Comes" : "Came"} home ${full(c.arrival)}`);
  if (c.size) add(`- Expected adult size: ${t(c.size)}`);
  add(`- Weight: ${c.weights.length ? c.weights.slice(-8).map((w) => `${w.kg} kg (${fmt(w.at, { day: "numeric", month: "short" })})`).join(", ") : "not logged"}`);
  add(`- Food: ${n(c.mealsPerDay, "meal")} a day${c.dailyGrams ? `, limit ${c.dailyGrams} g a day including ${c.treatGrams || 0} g for treats` : ", no daily limit set"}${c.foodBrand ? `, ${t(c.foodBrand)}` : ""}`);
  add(`- Usual day: up about ${c.wakeTime}, bed about ${c.bedtime}`, "");

  add("## How we train (from our trainer)",
    `- Toilet trips: every ${c.weeIntervalMin} minutes while awake, straight after waking, 15 minutes after a meal, 10 minutes after play, and last thing at night. If nothing happens in 5 minutes, go in and try again after 10 to 15`,
    `- Accidents are never told off. Interrupt calmly, go to the toilet spot, reward finishing there, and clean with an enzymatic cleaner`,
    `- The crate and playpen always mean good things. Build up time with the door closed a few minutes at a time`,
    `- ${name}'s name means "look at me". It is not a recall word`,
    `- New experiences are short, gentle and paired with food`);
  if (c.cues.length) add(`- Cue words: ${c.cues.map((q) => `"${t(q.word)}"${q.meaning ? ` (${t(q.meaning)})` : ""}`).join(", ")}`);
  add("");

  add("## Health");
  for (const h of c.treatments) add(`- ${h.label}: ${h.last ? `last given ${full(h.last)}${h.product ? ` (${t(h.product)})` : ""}, next due ${full(h.due)}` : "none logged"}, every ${h.every} days`);
  const due = c.health.filter((h) => !h.done && h.due).sort((a, b) => a.due.localeCompare(b.due));
  add(`- Coming up: ${due.length ? due.map((h) => `${t([h.kind, h.title].filter(Boolean).join(" – "))} on ${full(new Date(h.due + "T00:00").getTime())}`).join("; ") : "nothing scheduled"}`, "");

  const logs = c.training.filter((x) => x.skill === "log" && x.at >= from).sort((a, b) => a.at - b.at), social = {};
  for (const x of c.training.filter((x) => x.skill === "social").sort((a, b) => a.at - b.at)) social[x.item] = x;
  add("## Training", ...(logs.length ? logs.map((x) => `- ${fmt(x.at)}: ${t(x.what)}${x.of ? " (practised again)" : ""}`) : [`- Nothing logged in the last ${SHARE_DAYS} days`]));
  for (const [r, label] of [["happy", "Happy with"], ["unsure", "Unsure about"]]) {
    const l = Object.values(social).filter((x) => x.reaction === r); if (l.length) add(`- ${label}: ${l.map((x) => t(x.label || x.item)).join(", ")}`);
  }
  add("");

  add(`## Last ${SHARE_DAYS} days`);
  if (c.missing) add(`(Some older days could not be loaded.)`);
  let begun = false;
  for (let i = 0; i < SHARE_DAYS; i++) {
    const a = start(from, i), b = i === SHARE_DAYS - 1 ? now + 1 : start(from, i + 1), notes = notesIn(c.events, a, b), rows = c.events.filter((e) => e.at >= a && e.at < b && e.type !== "note").sort((x, y) => x.at - y.at);
    if (!rows.length && !notes.length && !begun) continue;   // days before the log began
    begun = true; add("", `### ${fmt(a)}${i === SHARE_DAYS - 1 ? " (today so far)" : ""}`);
    if (notes.length) add(...notes.map((x) => `Note: ${t(x.note)}`));
    if (!rows.length) { add("Nothing logged"); continue; }
    const k = countsIn(c.events, a, b), inside = (x) => (x ? ` (${x} indoors)` : "");
    add("Totals: " + [n(k.wee, "wee") + inside(k.weeIn), n(k.poo, "poo") + inside(k.pooIn), `${duration(k.sleepMs)} asleep`, n(k.meals, "meal") + (k.mealGrams ? ` (${k.mealGrams} g)` : ""),
      k.treatGrams && `${k.treatGrams} g treats`, k.play && `${k.play} play`, k.walk && n(k.walk, "walk")].filter(Boolean).join(", "));
    add(rows.map((e) => { const d = t(c.detail(e)); return `${hm(e.at)} ${(c.labels[e.type] || e.type).toLowerCase()}${e.grams ? ` ${e.grams} g` : ""}${d ? ` [${d}]` : ""}`; }).join("; "));
  }
  if (!begun) add("Nothing logged yet");
  return out.join("\n") + "\n";
}
