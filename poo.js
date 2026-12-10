// Poo diary: pure. Groups every poo (outside and indoors) by day and finds a simple 7-day pattern and gentle flags.
// General guidance only: wording is "usually / ask your vet", never a diagnosis.
const DAY = 864e5, HOUR = 36e5;
const isPoo = (t) => t === "poo" || t === "acc_poo";
const midnight = (ms) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
const dayKey = (ms) => new Date(ms).toLocaleDateString("en-CA");

export function pooDiary(events, now) {
  const poos = events.filter((e) => isPoo(e.type)).sort((a, b) => b.at - a.at);
  const days = [], by = new Map();
  const add = (at) => { const k = dayKey(at); if (!by.has(k)) { const d = { key: k, at: midnight(at), entries: [] }; by.set(k, d); days.push(d); } return by.get(k); };
  add(now);   // today always shows, even with nothing yet
  for (const e of poos) add(e.at).entries.push(e);
  days.sort((a, b) => b.at - a.at);

  // Pattern over the last 7 days (or since logging began, if shorter)
  const since = midnight(now) - 6 * DAY, recent = poos.filter((e) => e.at >= since);
  const first = events.length ? Math.min(...events.map((e) => e.at)) : now;
  const span = Math.max(1, Math.min(7, Math.round((midnight(now) - midnight(first)) / DAY) + 1));
  const perDay = Math.round((10 * recent.length) / span) / 10;
  const indoors = recent.filter((e) => e.type === "acc_poo").length;
  const counts = Array(24).fill(0);
  for (const e of recent) counts[new Date(e.at).getHours()]++;
  const usual = [];
  for (const [h, n] of counts.map((n, h) => [h, n]).sort((a, b) => b[1] - a[1] || a[0] - b[0])) {
    if (n < 2 || usual.length === 3) break;
    if (usual.every((u) => Math.abs(u - h) > 1)) usual.push(h);
  }
  usual.sort((a, b) => a - b);

  // Gentle flags from the last 24 hours
  const last24 = poos.filter((e) => now - e.at <= DAY), flags = [];
  const runny = last24.filter((e) => e.shape === "loose" || e.shape === "watery").length;
  if (runny >= 3) flags.push({ id: "runny", text: `Loose or watery ${runny} times in 24 h. Usually worth asking your vet if it continues.` });
  if (last24.some((e) => e.colour === "red" || e.colour === "pale")) flags.push({ id: "colour", text: "A red-streaked or pale poo was logged in the last 24 h. Usually worth asking your vet." });
  const busy = events.some((e) => now - e.at <= DAY);
  if (busy && !last24.length && poos.length) flags.push({ id: "none", text: "No poo logged in the last 24 h. If one was missed, add it; if not, ask your vet if it continues." });
  return { days, perDay, indoors, total: recent.length, usual, flags };
}
