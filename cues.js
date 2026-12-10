// Cue dictionary: pure. The words, sounds and gestures everyone uses with the puppy, so nobody sends mixed signals.
// Stored as settings/main.cues = [{word, gesture, meaning, when}]. Until the owners first edit, the trainer's cues below are shown.
export const MAX_CUES = 30;
const CAPS = { word: 40, gesture: 80, meaning: 120, when: 200 };

// The trainer's cues (GUIDELINES.md sections 1 and 4). "Good" is the marker; the dog's name means "look at me", not "come".
export function defaultCues(name = "Riley") {
  return [
    { word: "Outside", gesture: "", meaning: "We are going to the toilet spot", when: `Every time you take ${name} out to toilet. Calm and boring.` },
    { word: "Busy busy", gesture: "", meaning: "Go to the toilet", when: "At the spot. Then ignore him until he has gone." },
    { word: "Good", gesture: "", meaning: "Yes, that was right (the marker)", when: "The moment he finishes, or looks at you when his name is said. Follow with a food treat." },
    { word: name, gesture: "", meaning: "Look at me. Not a recall word", when: "In an upbeat voice. When he looks: say Good and give a treat." },
  ];
}

export function cleanCue(c) {
  const o = {};
  for (const k of Object.keys(CAPS)) o[k] = String(c?.[k] ?? "").trim().slice(0, CAPS[k]);
  return o;
}
export const normalise = (list) => (Array.isArray(list) ? list : []).map(cleanCue).filter((c) => c.word).slice(0, MAX_CUES);
// What to show: the saved list once the owners have edited it (even if emptied), otherwise the trainer's defaults.
export const cuesOf = (shared, name) => (Array.isArray(shared?.cues) ? normalise(shared.cues) : defaultCues(name));
export function move(list, i, dir) {
  const j = i + dir; if (i < 0 || j < 0 || i >= list.length || j >= list.length) return list;
  const out = list.slice(); [out[i], out[j]] = [out[j], out[i]]; return out;
}
