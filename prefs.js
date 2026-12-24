// What each phone can choose to receive (issue #4). Tiny and dependency-free, so the app and the sender share it.
export const KINDS = { trip: "A trip outside is due", treatment: "Treatments and appointments", photo: "Photo of the day", meal: "A planned meal is due" };
export const DEFAULT_PREFS = { trip: true, treatment: true, photo: false, meal: false, quiet: { on: true, from: "22:00", to: "06:00" } };
export const withDefaults = (p = {}) => ({ ...DEFAULT_PREFS, ...p, quiet: { ...DEFAULT_PREFS.quiet, ...(p.quiet || {}) } });
// "I'm out" (issue #36): a phone can pause its own reminders until a time. Stored as prefs.away = { until: ms }.
export const awayUntil = (p) => +(p && p.away && p.away.until) || 0;
export const isAway = (p, now) => awayUntil(p) > now;
