// Suggested daily routine: pure, no DOM or storage. dayPlan(ctx) → { stage, awakeMins, napMins, blocks: [...] }.
// Age bands come from the Royal Kennel Club's puppy guidance (via Riley's plan). Toilet rules follow GUIDELINES.md (see the comments at each rule).
const MIN = 6e4, WEEK = 7 * 864e5;

// sleepHours (total per 24h) is a planning assumption that falls with age, within "18–20 h for a young puppy".
// It needs confirming with the trainer or vet: the plan only says 18–20 h.
export const STAGES = [
  { id: "8-12w", from: 8, to: 12, awake: [45, 90], sleepHours: 19, meals: 4, nightToilets: 2, activityMins: 10,
    focus: ["name", "sit (lure)", "crate happy", "handling"] },
  { id: "12-16w", from: 12, to: 16, awake: [90, 120], sleepHours: 17.5, meals: [3, 4], nightToilets: 1, activityMins: 10,
    focus: ["recall in the garden", "down", "settle", "loose lead"] },
  { id: "4-6m", from: 16, to: 26, awake: [120, 180], sleepHours: 16, meals: [2, 3], nightToilets: 0, activityMins: 10,
    focus: ["recall on lead", "stay", "leave it"] },
  { id: "6m+", from: 26, to: 52, awake: [180, 240], sleepHours: 14, meals: 2, nightToilets: 0, activityMins: 15,
    focus: ["off-lead recall", "distance stays"] },
];
const EXERCISE_MINS_PER_MONTH = 5, MAX_EXERCISE_SESSIONS = 2;   // per session, from the plan
const AFTER_MEAL = 15, AFTER_PLAY = 10;                         // GUIDELINES.md §1 (the plan's 20 min is rounded up there)

export function stageFor(weeks) {
  const w = Math.max(STAGES[0].from, weeks);
  return STAGES.find((s) => w >= s.from && w < s.to) || STAGES[STAGES.length - 1];
}
const mid = ([a, b]) => (a + b) / 2;
const at = (day0, hhmm, fallback) => {
  const [h, m] = String(hhmm || fallback).split(":").map(Number);
  return day0 + ((h || 0) * 60 + (m || 0)) * MIN;
};

// Awake windows and nap lengths for the day: the largest number of windows that keeps each inside the age band.
export function shape(stage, dayMins) {
  const nightMins = 1440 - dayMins, sleepDay = Math.max(0, stage.sleepHours * 60 - nightMins);
  const awakeTotal = Math.max(30, dayMins - sleepDay);
  let n = 1;
  for (let k = 1; k <= 12; k++) { const a = awakeTotal / k; if (a >= stage.awake[0] && a <= stage.awake[1]) n = k; }
  if (!(awakeTotal / n >= stage.awake[0] && awakeTotal / n <= stage.awake[1])) n = Math.max(1, Math.round(awakeTotal / mid(stage.awake)));
  const naps = n - 1;
  return { windows: n, awakeMins: Math.round(awakeTotal / n), napMins: naps ? Math.round(sleepDay / naps) : 0 };
}

function mealsFor(stage, mealsPerDay) {
  return Math.max(1, Math.round(mealsPerDay || [].concat(stage.meals).slice(-1)[0]));
}

// Build blocks from an awake start to bedtime. `mealsLeft` meals are spread evenly, last one 3 h before bed.
function build(c, stage, shp, start, bedAt, mealsLeft, firstWindow) {
  const blocks = [], push = (b) => blocks.push({ until: b.at, ...b });
  // Meals come first: evenly spaced from just after waking to 3 h before bed, so the day is fed evenly.
  // The naps then bend around them: a meal that falls inside a nap wakes him early (the nap is shortened),
  // a meal just before a nap moves a little earlier, so he is never fed while asleep or just before settling.
  const lastMeal = bedAt - 3 * 60 * MIN, first = start + 20 * MIN, rnd = (t) => Math.round(t / (5 * MIN)) * 5 * MIN;
  const mealAt = Array.from({ length: mealsLeft }, (_, i) =>
    rnd(mealsLeft === 1 ? first : first + (i * (Math.max(first, lastMeal) - first)) / (mealsLeft - 1)));
  const wins = [];
  for (let t = start; t < bedAt - 10 * MIN;) {
    let end = Math.min(t + shp.awakeMins * MIN, bedAt), nap = shp.napMins * MIN;
    // the last cycle before bed: a short nap and a last awake stretch, or no nap at all and stay up until bed
    if (end < bedAt && bedAt - end < nap + shp.awakeMins * MIN) {
      const room = bedAt - end;
      if (room - shp.awakeMins * MIN >= 30 * MIN) nap = room - shp.awakeMins * MIN; else end = bedAt;
    }
    wins.push({ start: t, end, last: end >= bedAt, nap });
    let next = end + nap;
    mealAt.forEach((m, i) => {
      if (m > end - 30 * MIN && m < end && !(end >= bedAt)) mealAt[i] = rnd(Math.max(t + 5 * MIN, end - 30 * MIN));   // too close to nap: a little earlier
      else if (m >= end && m < end + nap) {
        if (m - end >= 30 * MIN) next = Math.min(next, m - 5 * MIN);                                               // inside the nap: wake him for it
        else mealAt[i] = rnd(Math.max(t + 5 * MIN, end - 30 * MIN));
      }
    });
    wins[wins.length - 1].nap = next - end;   // a nap cut short for a meal says so
    t = next;
  }
  const ageMonths = c.weeks / 4.345, walkMins = Math.round(ageMonths * EXERCISE_MINS_PER_MONTH);
  const walking = c.walksFrom != null && c.now >= c.walksFrom;
  let sessions = 0;
  const focus = stage.focus[Math.floor(c.day0 / 864e5) % stage.focus.length];
  wins.forEach((w, j) => {
    const len = (w.end - w.start) / MIN;
    let t = w.start;
    push({ at: t, kind: "out", title: j === 0 && firstWindow ? "Wake up, then out" : "Out for a wee", hint: "“Outside”, then “Busy busy”" });
    let free = 5;
    const here = mealAt.filter((m) => m >= w.start && m < w.end).sort((a, b) => a - b);
    for (const m of here) {
      push({ at: m, kind: "meal", title: "Meal", hint: "In the playpen" });
      push({ at: m + AFTER_MEAL * MIN, kind: "out", title: "Out after eating", hint: "" });
      free = Math.max(free, (m - w.start) / MIN + AFTER_MEAL + 15);   // no exercise just after eating
    }
    const act = stage.activityMins;
    if (free + act + AFTER_PLAY + 5 <= len - (w.last ? 0 : 10)) {
      const mins = Math.min(act, 15);
      const doTrain = sessions % 2 === 0 || stage.id === "8-12w";
      const exercise = walking && sessions < MAX_EXERCISE_SESSIONS && !doTrain;
      push({ at: w.start + free * MIN, until: w.start + (free + mins) * MIN, kind: exercise ? "walk" : doTrain ? "train" : "play",
        title: exercise ? `Walk, about ${walkMins} min` : doTrain ? `Train: ${focus}` : "Play",
        hint: exercise ? "Meals not just before or after" : doTrain ? `${mins} min, treats ready` : "Short and calm" });
      sessions++;
      push({ at: w.start + (free + mins + AFTER_PLAY) * MIN, kind: "out", title: "Out after play", hint: "" });
    }
    if (!w.last) {
      push({ at: w.end - 10 * MIN, kind: "out", title: "Out, then settle", hint: "Chew or Kong first, crate when tired" });
      push({ at: w.end, until: w.end + w.nap, kind: "nap", title: "Nap", hint: w.nap ? `about ${Math.round(w.nap / 6e4 / 6) / 10} h` : "" });
    } else {
      push({ at: bedAt - 30 * MIN, kind: "out", title: "Last trip out", hint: "Calm and boring" });
      push({ at: bedAt, until: bedAt, kind: "bed", title: "Bed", hint: stage.nightToilets ? `Expect ${stage.nightToilets} night trip${stage.nightToilets > 1 ? "s" : ""}: quiet, no play` : "Bed or crate in your room" });
    }
  });
  // household rule: out at least every `weeIntervalMin` while awake
  const gap = (c.weeIntervalMin || 60) * MIN;
  for (const w of wins) {
    const outs = blocks.filter((b) => b.kind === "out" && b.at >= w.start && b.at < w.end).map((b) => b.at).sort((a, b) => a - b);
    for (let i = 0, prev = w.start; i <= outs.length; i++) {
      const next = i < outs.length ? outs[i] : w.end - 10 * MIN;
      for (let t = prev + gap; t < next - 10 * MIN; t += gap) push({ at: t, kind: "out", title: "Out for a wee", hint: "" });
      prev = next;
    }
  }
  return blocks;
}

// Your own day. A template is [{id, at: "HH:MM", kind, title, hint?}], saved by the household; when present it replaces the suggested plan.
export const KIND_TITLE = { out: "Out for a wee", meal: "Meal", train: "Train", play: "Play", walk: "Walk", nap: "Nap", bed: "Bed" };
const KIND_HINT = { out: "“Outside”, then “Busy busy”", meal: "In the playpen", train: "Treats ready", play: "Short and calm", nap: "Chew or Kong first, crate when tired" };
const hhmm = (ms) => { const d = new Date(ms), m = Math.min(1430, Math.round((d.getHours() * 60 + d.getMinutes()) / 10) * 10); return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); };
export function toTemplate(blocks) {
  return blocks.filter((b) => KIND_TITLE[b.kind]).map((b, i) => ({ id: b.id || `b${i}`, at: hhmm(b.at), kind: b.kind, title: b.title, hint: b.hint || "" }));
}

// ---- Day editor helpers (pure). A draft is the template list above; the editor groups it by kind. ----
export const snap = (hm) => fromMin(toMin(hm));   // any "HH:MM" to the nearest 10 minutes
export const KIND_LABEL = { out: "Toilet trips", meal: "Meals", nap: "Naps", train: "Training", play: "Play", walk: "Walks", bed: "Bedtime" };
export const KIND_ORDER = ["out", "meal", "nap", "train", "play", "walk", "bed"];
const toMin = (hm) => { const [h, m] = String(hm || "00:00").split(":").map(Number); return (h || 0) * 60 + (m || 0); };
export const STEP = 10;   // the editor works in 10-minute blocks, so times always end in 0
const fromMin = (m) => { const v = Math.max(0, Math.min(1430, Math.round(m / STEP) * STEP)); return String(Math.floor(v / 60)).padStart(2, "0") + ":" + String(v % 60).padStart(2, "0"); };
// Where an item type usually sits in the day: [earliest after the start, latest before bed] in minutes.
const SPREAD = { out: [0, 30], meal: [20, 180], nap: [45, 120], train: [60, 120], play: [60, 120], walk: [90, 150] };
export function spreadTimes(kind, n, start, bed) {
  const s = toMin(start), b = toMin(bed);
  if (kind === "bed") return n > 0 ? [fromMin(b)] : [];
  const [lead, tail] = SPREAD[kind] || [60, 120];
  const a = s + lead, z = Math.max(a, b - tail);
  return Array.from({ length: Math.max(0, n) }, (_, i) => fromMin(n === 1 ? (kind === "meal" || kind === "out" ? a : (a + z) / 2) : a + (i * (z - a)) / (n - 1)));
}
// Show, hide or change how many of one type: the times are re-spaced evenly (existing ids and names are reused).
export function withCount(list, kind, n, start, bed, id = () => Math.random().toString(36).slice(2, 9)) {
  const mine = list.filter((x) => x.kind === kind), times = spreadTimes(kind, n, start, bed);
  const made = times.map((at, i) => ({ id: mine[i]?.id || id(), at, kind, title: mine[i]?.title || KIND_TITLE[kind], hint: mine[i]?.hint ?? KIND_HINT[kind] ?? "" }));
  return [...list.filter((x) => x.kind !== kind), ...made].sort((x, y) => x.at.localeCompare(y.at));
}
// A new start of day moves every time with it (bedtime stays where it is).
export function withStart(list, oldStart, newStart, bed) {
  const d = toMin(newStart) - toMin(oldStart), cap = toMin(bed) - STEP;
  return list.map((x) => (x.kind === "bed" ? x : { ...x, at: fromMin(Math.min(cap, Math.max(0, toMin(x.at) + d))) })).sort((x, y) => x.at.localeCompare(y.at));
}

export function dayPlan(c) {
  const day0 = new Date(c.now).setHours(0, 0, 0, 0), weeks = (c.now - c.dob) / WEEK;
  const stage = stageFor(weeks), ctx = { ...c, day0, weeks };
  const bedAt = at(day0, c.bed, "22:00"), plannedWake = at(day0, c.wake, "06:30");
  const evs = (c.events || []).filter((e) => e.at >= day0).sort((a, b) => a.at - b.at);
  const wakeAt = evs.find((e) => e.type === "wake")?.at ?? plannedWake;
  const shp = shape(stage, Math.max(60, (bedAt - wakeAt) / MIN));
  const meals = mealsFor(stage, c.mealsPerDay);
  const custom = Array.isArray(c.custom) && c.custom.length > 0;
  let blocks = custom
    ? c.custom.filter((x) => KIND_TITLE[x.kind]).map((x) => { const t = at(day0, x.at, "06:30");
        return { id: x.id, at: t, until: x.kind === "nap" ? t + shp.napMins * MIN : t, kind: x.kind, title: x.title || KIND_TITLE[x.kind], hint: x.hint ?? KIND_HINT[x.kind] ?? "", custom: true }; })
    : build(ctx, stage, shp, wakeAt, bedAt, meals, true);

  // Adapt to the day so far: re-plan from the latest sleep or wake, with only the meals still to come.
  // (Not for the household's own times: those stay where they were put.)
  const lastState = [...evs].reverse().find((e) => e.type === "sleep" || e.type === "wake");
  const mealsDone = evs.filter((e) => e.type === "meal").length;
  if (!custom && lastState && !(lastState.type === "wake" && lastState.at === wakeAt)) {
    const awakeFrom = lastState.type === "sleep" ? lastState.at + shp.napMins * MIN : lastState.at;
    if (awakeFrom < bedAt - 30 * MIN) {
      const keep = blocks.filter((b) => b.at < lastState.at);
      const rest = build(ctx, stage, shp, awakeFrom, bedAt, Math.max(0, meals - Math.max(mealsDone, keep.filter((b) => b.kind === "meal").length)), false);   // meals already planned earlier today count as given
      if (lastState.type === "sleep") keep.push({ at: lastState.at, until: awakeFrom, kind: "nap", title: "Nap", hint: "" });
      // the first block of the re-plan is "out" at the wake time; label it clearly
      if (rest[0]) rest[0] = { ...rest[0], title: "Awake, out for a wee" };
      blocks = [...keep, ...rest];
    }
  }
  blocks.sort((a, b) => a.at - b.at || (a.kind === "out" ? 1 : -1));
  // drop trips within 10 min of another
  if (!custom) blocks = blocks.filter((b, i, arr) => b.kind !== "out" || !arr.slice(0, i).some((p) => p.kind === "out" && b.at - p.at < 10 * MIN));

  // Mark what is done from today's log: each logged entry is matched to the nearest planned block of its kind,
  // so ticking something early or late still counts. A block remembers its entry (eventId) so it can be unticked.
  const KINDS = { wee: ["out"], poo: ["out"], out: ["out"], walk: ["walk", "out"], meal: ["meal"], sleep: ["nap"], play: ["train", "play"] };
  const OUT_REACH = 180 * MIN;   // a trip outside matches the nearest planned trip, within 3 h
  for (const b of blocks) { b.done = false; b.eventId = null; }
  for (const e of evs) {
    for (const kind of KINDS[e.type] || []) {
      const cands = blocks.filter((b) => !b.done && (b.kind === kind || (kind === "train" && b.kind === "play")));
      // meals, naps and play count in order (the 2nd meal logged is the 2nd meal block, whenever it was given);
      // trips outside are matched by time, because there are many of them
      const best = kind === "out" ? cands.filter((b) => Math.abs(b.at - e.at) <= OUT_REACH).sort((x, y) => Math.abs(x.at - e.at) - Math.abs(y.at - e.at))[0] : cands[0];
      if (best) { best.done = true; best.eventId = e.id ?? null; break; }
    }
  }
  return { stage: stage.id, custom, weeks: Math.floor(weeks), awakeMins: shp.awakeMins, napMins: shp.napMins, sleepHours: stage.sleepHours, blocks };
}
