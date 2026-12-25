import { openStore, DEMO } from "./store.js?v=ad80d7a5";
import { defaults, vapidKey } from "./config.js?v=ad80d7a5";
import { cuesOf, normalise, move, defaultCues } from "./cues.js?v=ad80d7a5";
import { countsIn, duration, diaryBlocks, notesIn, recentRepeat } from "./day.js?v=ad80d7a5";
import { pooDiary } from "./poo.js?v=ad80d7a5";
import { foodPlan, cleanLimit, cleanTreat, treatGramsOf, LIMIT_STEP, TREAT_STEP, TREAT_BUDGET_STEP } from "./food.js?v=ad80d7a5";
import { dayPlan, toTemplate, KIND_TITLE, KIND_LABEL, KIND_ORDER, withCount, withStart, snap } from "./routine.js?v=ad80d7a5";
import { coach, SOCIAL_GROUPS, socialName } from "./coach.js?v=ad80d7a5";
import { claudeSummary, shareFrom } from "./share.js?v=ad80d7a5";
import { compressPhoto, exifTakenAt } from "./photos.js?v=ad80d7a5";
import { withDefaults, awayUntil, isAway } from "./prefs.js?v=ad80d7a5";
import { AFTER_MEAL, AFTER_PLAY, RETRY_AFTER_NOTHING } from "./planner.js?v=ad80d7a5";

const $ = (s) => document.querySelector(s);
const ls = { get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
             set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
             del: (k) => { try { localStorage.removeItem(k); } catch {} } };
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const MIN = 60000, DAY = 864e5, WEEK = 7 * DAY;
const LABEL = { wee: "Wee outside", poo: "Poo outside", out: "Out – nothing", acc_wee: "Wee indoors", acc_poo: "Poo indoors",
  meal: "Meal", treat: "Treat", play: "Play / training", excited: "Visitors / excited", sleep: "Fell asleep", wake: "Woke up", walk: "Walk" };
// Optional poo detail (issue #11). General notes for the vet, never a diagnosis.
const SHAPES = { firm: "Firm", soft: "Soft", loose: "Loose", watery: "Watery" };
const COLOURS = { usual: "Usual", dark: "Dark", pale: "Pale", green: "Green or yellow", red: "Red-streaked" };
const isPoo = (t) => t === "poo" || t === "acc_poo";
const pooDetail = (e) => [SHAPES[e.shape], COLOURS[e.colour], e.note].filter(Boolean).join(" · ");
const EMOJI = { wee: "💧", poo: "💩", out: "🚪", acc_wee: "⚠️", acc_poo: "⚠️", meal: "🍽️", treat: "🦴", play: "🎾", excited: "🎉",
  sleep: "😴", wake: "☀️", walk: "🦮" };
const TREAT = { worming: "Worming", flea: "Flea & tick" };

let store, events = [], health = [], weights = [], treatments = [], training = [], photos = [], shared = { ...defaults };
let me = ls.get("riley:me", ""), household = ls.get("riley:hh", "");
let role = "owner", sitterUntil = 0, invites = [], memberDocs = [];   // role is "sitter" on a device opened with an invite link
const inviteId = () => ls.get("riley:invite", "");
const SITTER_TABS = ["log", "today", "guide"];
const activeSitters = () => invites.filter((i) => i.startsAt <= Date.now() && i.expiresAt > Date.now());

// =====================================================================
// Setup
// =====================================================================
const params = new URLSearchParams(location.search);
if (params.get("h")) { household = params.get("h"); ls.set("riley:hh", household); if (!params.get("i")) ls.del("riley:invite"); }
if (params.get("i")) ls.set("riley:invite", params.get("i"));   // a sitter invite link: ?h=<household>&i=<invite>
if (params.get("h") || params.get("i")) history.replaceState(null, "", location.pathname);
if (DEMO) { $("#setupDemo").classList.remove("hidden"); $("#demoNote").classList.remove("hidden"); }

function showSetup() {
  $("#setup").classList.remove("hidden");
  if (household) $("#joinCode").value = household;
  $("#setupName").value = me;
  $("#createHh").onclick = () => {
    const rnd = crypto.getRandomValues(new Uint8Array(12));
    join("riley-" + Array.from(rnd, (b) => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join(""));
  };
  $("#joinHh").onclick = () => { const c = $("#joinCode").value.trim(); if (c.length >= 16) join(c); else alert("That code looks too short."); };
}
function join(code) {
  const n = $("#setupName").value.trim();
  if (!n) { $("#setupName").focus(); return; }
  me = n; household = code; ls.set("riley:me", me); ls.set("riley:hh", household);
  $("#setup").classList.add("hidden"); start();
}

let subscribed = false;
const liveSince = Date.now() - 10 * 864e5;   // events from here on are always loaded and live; the Diary fetches older days when asked

// ---- Google sign-in and owner access (rules are in firestore.rules) ----
function showSignIn(problem) {
  $("#app").classList.add("hidden"); $("#signin").classList.remove("hidden");
  const err = $("#signinErr"), email = store.user()?.email;
  err.classList.toggle("hidden", !problem);
  if (problem === "denied") err.textContent = `${email || "This Google account"} couldn't be set up as an owner. Either it isn't on the owners list (ask the other owner to add your email in Settings, or sign in with a different account), or the new Firestore rules haven't been published yet (see the README).`;
  else if (problem && problem !== "denied") err.textContent = problem;
  $("#googleBtn").textContent = email ? "Sign in with a different Google account" : "Sign in with Google";
  $("#googleBtn").onclick = async () => {
    err.classList.add("hidden");
    try { if (email) await store.signOut(); await store.signIn(); start(); }
    catch (e) { if (e.code === "auth/popup-closed-by-user" || e.code === "auth/cancelled-popup-request") return; err.textContent = signInMessage(e); err.classList.remove("hidden"); }
  };
  $("#signinLeave").onclick = () => { ls.del("riley:hh"); location.reload(); };
}
function signInMessage(e) {
  if (e.code === "auth/unauthorized-domain") return "This site isn't an authorised domain in Firebase yet (Authentication → Settings → Authorised domains).";
  if (e.code === "auth/operation-not-allowed") return "Google sign-in isn't switched on in Firebase yet (Authentication → Sign-in method → Google).";
  return "Couldn't sign in: " + (e.message || e.code);
}
// Make sure this Google account has a members/<uid> record. The first account to arrive creates the owners
// list (containing itself), so the existing household is claimed by whoever signs in first.
async function claimAccess() {
  const user = store.user(); if (!user) return "ok";  // demo mode
  if (ls.get("riley:access") === `${household}|${user.uid}`) return "ok";   // been in before: open now. The rules still decide, and a refusal shows the sign-in screen
  const ok = () => { ls.set("riley:access", `${household}|${user.uid}`); return "ok"; };
  const email = (user.email || "").toLowerCase();
  const record = () => ({ role: "owner", name: me || user.displayName || email, email, createdAt: Date.now() });
  try { if (await store.get("members", user.uid)) return ok(); } catch {}
  try { await store.setDoc("members", user.uid, record()); return "ok"; } catch {}
  try { await store.setDoc("meta", "owners", { emails: [email] }); } catch { return "denied"; }
  try { await store.setDoc("members", user.uid, record()); return "ok"; } catch { return "denied"; }
}
let ownerEmails = [];
async function loadOwners() {
  if (!store.user()) return;
  try { ownerEmails = (await store.get("meta", "owners"))?.emails || []; } catch {}
  const mine = (store.user().email || "").toLowerCase(), others = ownerEmails.filter((e) => e !== mine);
  $("#ownersField").classList.remove("hidden"); $("#signOutBtn").classList.remove("hidden");
  $("#sOwn1").value = mine; $("#sOwn1").readOnly = true; $("#sOwn2").value = others[0] || "";
}
$("#signOutBtn").onclick = async () => { if (confirm("Sign out of Google on this device?")) { await store.signOut(); location.reload(); } };

// =====================================================================
// Sitters: an invite link + a PIN (rules in firestore.rules). Owners create and revoke invites in Settings.
// =====================================================================
async function sitterState() {
  const uid = store.user()?.uid; if (!uid) return { why: "pin" };
  let m = null; try { m = await store.get("members", uid); } catch {}
  if (!m || m.role !== "sitter" || m.inviteId !== inviteId()) return { why: "pin" };
  if (m.expiresAt <= Date.now()) return { why: "expired", until: m.expiresAt };
  me = m.name; sitterUntil = m.expiresAt; return { ok: true };
}
async function startSitter() {
  role = "sitter"; document.body.classList.add("sitter");
  const st = await sitterState();
  if (!st.ok) return showPin(st);
  $("#sitterGate").classList.add("hidden"); $("#app").classList.remove("hidden");
  $("#sitterBar").innerHTML = `Hi <b>${esc(me)}</b> · your access runs until ${esc(fmtDay(sitterUntil - 1))}`;
  $("#sitterBar").classList.remove("hidden");
  applyView(); begin();
}
function showPin(st) {
  $("#app").classList.add("hidden"); $("#sitterGate").classList.remove("hidden");
  const ended = st.why === "expired" || st.why === "revoked";
  $("#pinWrap").classList.toggle("hidden", ended); $("#pinGo").classList.toggle("hidden", ended);
  $("#pinErr").textContent = "";
  $("#sitterMsg").textContent = st.why === "expired" ? `Your access ended on ${fmtDay(st.until - 1)}. Ask for a new invite if you are still helping.`
    : st.why === "revoked" ? "Your access has ended." : "Enter the 6-digit PIN you were given to open the app.";
  $("#pinGo").onclick = submitPin;
  $("#pinInput").onkeydown = (e) => { if (e.key === "Enter") submitPin(); };   // never return false here: that would swallow every key
  $("#sitterLeave").onclick = async () => { ls.del("riley:invite"); try { await store?.signOut(); } catch {} location.reload(); };
}
async function submitPin() {
  const err = $("#pinErr"), pin = $("#pinInput").value.trim(), fail = (m) => { err.textContent = m; };
  if (!/^\d{6}$/.test(pin)) return fail("The PIN is 6 digits.");
  $("#pinGo").disabled = true;
  try {
    if (!store.user()) await store.signInSitter();
    const inv = await store.get("invites", inviteId());
    if (!inv) return fail("This invite isn't valid any more. Ask for a new link.");
    if (inv.expiresAt <= Date.now()) return fail("This invite has ended. Ask for a new link.");
    if (inv.startsAt > Date.now()) return fail(`This invite starts on ${fmtDay(inv.startsAt)}.`);
    await store.setDoc("members", store.user().uid, { role: "sitter", name: inv.name, startsAt: store.ts(inv.startsAt),
      expiresAt: store.ts(inv.expiresAt), inviteId: inviteId(), pin });
    err.textContent = ""; $("#pinInput").value = "";
    return startSitter();
  } catch (e) {
    fail(e.code === "permission-denied" ? "That PIN didn't work. Check it and try again."
      : e.code === "auth/operation-not-allowed" ? "Anonymous sign-in isn't switched on in Firebase yet (Authentication → Sign-in method → Anonymous)."
      : "Couldn't connect: " + (e.message || e.code));
  } finally { $("#pinGo").disabled = false; }
}

const randId = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join("");
function renderSitters() {
  const box = $("#sitterList"), now = Date.now();
  box.innerHTML = invites.length ? "" : `<div class="empty">No sitters yet</div>`;
  [...invites].sort((x, y) => y.startsAt - x.startsAt).forEach((i) => {
    const status = i.expiresAt <= now ? "Ended" : i.startsAt > now ? `Starts ${fmtDay(i.startsAt)}` : "Active";
    const el = document.createElement("div"); el.className = "srow";
    el.innerHTML = `<div class="what">${esc(i.name)}<small>${fmtDay(i.startsAt)} – ${fmtDay(i.expiresAt - 1)} · ${status}</small></div>
      <button type="button" data-a="show">Link &amp; PIN</button>
      <button type="button" class="danger" data-a="revoke">${status === "Ended" ? "Remove" : "Revoke"}</button>`;
    el.querySelector('[data-a="show"]').onclick = async () => showInvite(i, (await store.get("invitePins", i.id).catch(() => null))?.pin || "");
    el.querySelector('[data-a="revoke"]').onclick = () => revokeInvite(i);
    box.append(el);
  });
}
function showInvite(i, pin) {
  const link = `${location.origin}${location.pathname}?h=${encodeURIComponent(household)}&i=${i.id}`;
  $("#invTitle").textContent = `Invite for ${i.name}`; $("#invLink").value = link; $("#invPin").textContent = pin || "······";
  $("#invShare").onclick = async () => {
    try { if (navigator.share) await navigator.share({ title: `${shared.dogName}'s app`, text: `Hi ${i.name}, here's the link to ${shared.dogName}'s app. I'll tell you the PIN separately.`, url: link });
          else { await navigator.clipboard.writeText(link); toast("Link copied"); } } catch {}
  };
  $("#invCopyPin").onclick = async () => { try { await navigator.clipboard.writeText(pin); toast("PIN copied"); } catch { toast("PIN: " + pin); } };
  $("#invDone").onclick = () => $("#inviteModal").classList.add("hidden");
  $("#inviteModal").classList.remove("hidden");
}
async function revokeInvite(i) {
  if (!confirm(`Remove ${i.name}'s access now? They'll be signed out straight away.`)) return;
  for (const m of memberDocs.filter((m) => m.inviteId === i.id)) await store.remove("members", m.id);
  await store.remove("invites", i.id); await store.remove("invitePins", i.id);
  toast(`${i.name}'s access removed`);
}
$("#invCreate").onclick = async () => {
  const err = $("#invErr"), name = $("#invName").value.trim(), from = $("#invFrom").value, to = $("#invTo").value;
  const fail = (m) => { err.textContent = m; err.classList.remove("hidden"); };
  if (!name) return fail("Add the sitter's name");
  if (!from || !to) return fail("Pick the dates");
  const startsAt = new Date(from + "T00:00").getTime(), expiresAt = new Date(to + "T23:59:59").getTime() + 999;
  if (!(expiresAt > startsAt)) return fail("The end date must be after the start");
  if (expiresAt < Date.now()) return fail("That's already in the past");
  if (expiresAt - startsAt > 60 * DAY) return fail("Sitter access is limited to 60 days at a time");
  err.classList.add("hidden");
  const id = randId(22), pin = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e6).padStart(6, "0");
  try {
    await store.setDoc("invites", id, { name, startsAt: store.ts(startsAt), expiresAt: store.ts(expiresAt), createdAt: store.ts(Date.now()) });
    await store.setDoc("invitePins", id, { pin });
  } catch (e) { return fail("Couldn't create the invite: " + (e.message || e.code)); }
  $("#invName").value = ""; showInvite({ id, name }, pin);
};

// =====================================================================
// Reminders on this device (issue #4). The sender is scripts/reminders/send.mjs, run every 5 minutes by GitHub Actions.
// =====================================================================
// This phone's choices are also kept locally: the sender removes a phone whose token has expired, and re-registering must not reset them.
const savedPrefs = () => { try { return withDefaults(JSON.parse(ls.get("riley:pushPrefs", "{}"))); } catch { return withDefaults(); } };
let remId = ls.get("riley:push", ""), remPrefs = savedPrefs(), remChecked = null;   // remChecked: when the sender last looked (undefined = never, null = not known)
const saveRemPrefs = () => { ls.set("riley:pushPrefs", JSON.stringify(remPrefs)); if (remId) store.setDoc("devices", remId, { prefs: remPrefs, updatedAt: Date.now() }); };
async function checkReminders() {   // on opening Settings: are reminders still being checked?
  if (!remId || role !== "owner") return;
  try { const d = await store.get("devices", remId); remChecked = d ? d.checkedAt : null; } catch { remChecked = null; }
  renderRemChecked();
}
function renderRemChecked() {
  const el = $("#remChecked"), late = !remChecked || Date.now() - remChecked > 30 * MIN;
  el.classList.toggle("hidden", remChecked === null ); el.classList.toggle("late", !!remChecked && late);
  if (remChecked !== null) el.textContent = !late ? `Working. Last checked at ${hm(remChecked)}`
    : remChecked ? `Reminders may be late. Last checked ${fmtDay(remChecked)} at ${hm(remChecked)}` : "Not checked yet. This can take a few minutes after you turn reminders on.";
}
const sha = async (s) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))), (b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
const iosBrowser = () => (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1))
  && !(navigator.standalone || matchMedia("(display-mode: standalone)").matches);
async function saveDevice(token) {
  const id = await sha(token);
  if (remId && remId !== id) await store.remove("devices", remId).catch(() => {});   // the phone was given a new token
  remId = id; ls.set("riley:push", id);
  await store.setDoc("devices", id, { token, name: me, uid: store.user()?.uid || "", prefs: remPrefs, updatedAt: Date.now() });
}
function renderReminders() {
  const on = !!remId, blocked = store.push.permission() === "denied" && !on;
  $("#remOn").classList.toggle("hidden", on); $("#remPrefs").classList.toggle("hidden", !on);
  $("#remMsg").textContent = on ? "Reminders for this phone. Quiet hours use UK time."
    : blocked ? "Notifications are blocked. Allow them in your phone settings."
    : "Alerts for trips, treatments and appointments. Each phone chooses its own.";
  $("#remTrip").checked = remPrefs.trip; $("#remTreat").checked = remPrefs.treatment; $("#remPhoto").checked = remPrefs.photo; $("#remMeal").checked = remPrefs.meal;
  $("#remQuiet").checked = remPrefs.quiet.on; $("#remFrom").value = remPrefs.quiet.from; $("#remTo").value = remPrefs.quiet.to;
  $("#remQuietTimes").classList.toggle("hidden", !remPrefs.quiet.on);
  renderAway();
}
async function initReminders() {
  if (role !== "owner" || !store.push) return;
  const supported = await store.push.supported();
  if (!supported && !iosBrowser()) return;                 // this browser can't do push: show nothing
  $("#remindersBox").classList.remove("hidden");
  const note = (t) => { $("#remMsg").textContent = t; $("#remOn").classList.add("hidden"); $("#remPrefs").classList.add("hidden"); };
  if (!supported) return note("To get reminders on an iPhone or iPad, add this app to your Home Screen first (Share, then Add to Home Screen) and open it from there.");
  if (!vapidKey || vapidKey === "PASTE_ME") return note("Reminders need a web push key in config.js. See the README, section Reminders.");
  if (remId && store.push.permission() === "granted") {    // already on: pick up this phone's saved choices and refresh its token
    const d = await store.get("devices", remId).catch(() => null);
    if (d) { remPrefs = withDefaults(d.prefs); remChecked = d.checkedAt; ls.set("riley:pushPrefs", JSON.stringify(remPrefs)); }
    try { await saveDevice(await store.push.token(vapidKey)); } catch (e) { console.error(e); }
  } else if (remId) { remId = ""; ls.del("riley:push"); }   // permission was taken away
  renderReminders(); renderRemChecked();
}
$("#remOn").onclick = async () => {
  try { await saveDevice(await store.push.enable(vapidKey)); remChecked = undefined; toast("Reminders are on for this device"); }
  catch (e) { toast(e.code === "denied" ? "Notifications are blocked" : "Couldn't turn on reminders: " + (e.message || e.code)); }
  renderReminders(); renderRemChecked();
};
$("#remOff").onclick = async () => {
  await store.push.disable(); if (remId) await store.remove("devices", remId).catch(() => {});
  remId = ""; ls.del("riley:push"); renderReminders(); toast("Reminders are off for this device");
};
$("#remTest").onclick = () => store.push.test(`${shared.dogName || "Riley"}: test`, "Reminders are working on this device.").catch((e) => toast("Couldn't show it: " + (e.message || e.code)));
// "I'm out" (#36): pauses this phone's reminders until a time. One tap on the header sets 2 hours; tap again to change or end it.
const awayNow = () => !!remId && isAway(remPrefs, Date.now());
function setAway(until) {
  remPrefs = { ...remPrefs, away: { until } };
  saveRemPrefs();
  renderAway();
}
const tomorrowMorning = () => { const [h, m] = String(shared.wakeTime || "06:30").split(":").map(Number), d = new Date(); d.setHours(h || 6, m || 0, 0, 0); if (d <= Date.now()) d.setDate(d.getDate() + 1); return d.getTime(); };
function renderAway() {
  const btn = $("#awayBtn"); if (!btn) return;
  const on = awayNow(), until = awayUntil(remPrefs), show = !!remId && role === "owner";
  btn.classList.toggle("hidden", !show); btn.classList.toggle("away", on && show);
  btn.querySelector("span").textContent = on ? hm(until) : "";
  btn.setAttribute("aria-label", on ? `Away until ${hm(until)}. Tap to change` : "I'm out: pause reminders on this phone");
  $("#remAwayText").textContent = on ? `Reminders paused until ${hm(until)}` : "Going out? Pause reminders on this phone.";
  $("#remAway").textContent = on ? "Change" : "I'm out";
  if (!$("#awaySheet").classList.contains("hidden")) renderAwaySheet();
}
function renderAwaySheet() {
  const on = awayNow();
  $("#awayNote").textContent = on ? `Reminders are paused on this phone until ${hm(awayUntil(remPrefs))}. They start again by themselves.` : "Pauses reminders on this phone only. They start again by themselves.";
  $("#awayBack").classList.toggle("hidden", !on);
}
function startAway() {   // the one-tap path
  if (awayNow()) { $("#awaySheet").classList.remove("hidden"); renderAwaySheet(); return; }
  setAway(Date.now() + 2 * 36e5);
  toast(`Reminders paused until ${hm(awayUntil(remPrefs))}`, [["Undo", () => setAway(0)], ["Change", () => { $("#awaySheet").classList.remove("hidden"); renderAwaySheet(); }]], 8000);
}
$("#awayBtn").onclick = startAway; $("#remAway").onclick = startAway;
$("#awayGrid").onclick = (e) => {
  const h = e.target.closest("button")?.dataset.h; if (!h) return;
  setAway(h === "morning" ? tomorrowMorning() : Date.now() + +h * 36e5); $("#awaySheet").classList.add("hidden");
};
$("#awayHome").onclick = () => { setAway(0); $("#awaySheet").classList.add("hidden"); toast("Welcome home. Reminders are back on"); };
$("#awayPlus").onclick = () => setAway(Math.max(awayUntil(remPrefs), Date.now()) + 36e5);
$("#awayDone").onclick = () => $("#awaySheet").classList.add("hidden");
function savePrefs() {
  remPrefs = { ...remPrefs, trip: $("#remTrip").checked, treatment: $("#remTreat").checked, photo: $("#remPhoto").checked, meal: $("#remMeal").checked,
    quiet: { on: $("#remQuiet").checked, from: $("#remFrom").value || "22:00", to: $("#remTo").value || "06:00" } };
  $("#remQuietTimes").classList.toggle("hidden", !remPrefs.quiet.on);
  saveRemPrefs();
}
["#remTrip", "#remTreat", "#remPhoto", "#remMeal", "#remQuiet", "#remFrom", "#remTo"].forEach((id) => ($(id).onchange = savePrefs));

// Until the log has loaded, the buttons wait: a tap would have nowhere to go, and Nap / Woke up could be the wrong way round.
let loadTimer;
function loading(on) {
  document.body.classList.toggle("loading", on); clearTimeout(loadTimer);
  if (on) loadTimer = setTimeout(() => { if (!$("#app").classList.contains("hidden")) toast("Weak signal. Still opening the log…", [], 8000); }, 5000);
}
async function start() {
  loading(true);
  if (!inviteId()) $("#app").classList.remove("hidden");
  applyView();
  try { store = store || await openStore(household); }
  catch (e) { clearTimeout(loadTimer); $("#nudge").textContent = "Couldn't connect: " + e.message; $("#nudge").className = "nudge"; return; }
  if (inviteId()) return startSitter();   // opened from a sitter's invite link
  role = "owner"; document.body.classList.remove("sitter");
  if (store.needsSignIn()) return showSignIn();
  $("#signin").classList.add("hidden");
  const access = await claimAccess();
  if (access !== "ok") return showSignIn(access);
  begin();
}

// Start listening to the data this person may see (a sitter may only see events and settings).
function begin() {
  if (subscribed) return; subscribed = true;
  const owner = role === "owner";
  if (owner) { initReminders().catch(console.error); loadOwners(); $("#invFrom").value = dayKey(Date.now()); $("#invTo").value = dayKey(Date.now() + 7 * DAY); }
  const since = liveSince;
  store.subscribe("events", (rows, err) => { if (rows) { events = rows; loading(false); render(); } else if (err) (ls.del("riley:access"), owner ? showSignIn("denied") : showPin({ why: "revoked" })); }, since);
  if (owner) {
    store.subscribe("invites", (rows) => { if (rows) { invites = rows; renderSitters(); } });
    store.subscribe("members", (rows) => { if (rows) memberDocs = rows; });
    store.subscribe("profile", (rows) => { profErr = !rows; if (rows) priv = rows.find((r) => r.id === "main") || {}; renderProfile(); });
    store.subscribe("health", (rows) => { if (rows) { health = rows; renderHealth(); } });
    store.subscribe("weights", (rows) => { if (rows) { weights = rows.sort((a, b) => a.at - b.at); renderWeights(); render(); } });
    store.subscribe("treatments", (rows) => { if (rows) { treatments = rows; renderHealth(); render(); } });
    store.subscribe("training", (rows) => { if (rows) { training = rows.sort((a, b) => a.at - b.at); renderTrain(); render(); } });
    store.subscribe("photos", (rows) => { if (rows) { photos = rows.sort((a, b) => a.day.localeCompare(b.day)); renderPhotos(); render(); if (isDisplay() && $("#carousel").classList.contains("none")) slide(); } });
  }
  store.subscribe("settings", (rows) => {
    const s = rows && rows.find((r) => r.id === "main");
    shared = { ...defaults, ...(s || {}), intervals: { ...defaults.intervals, ...(s?.intervals || {}) } };
    ensureMember();
    fillSettings(); render(); renderHealth(); renderTrain(); renderPhotos();
  });
  setInterval(() => { render(); if (role === "sitter" && sitterUntil && Date.now() >= sitterUntil) location.reload(); }, 20000);
  render(); renderHealth(); renderTrain();
}

// Each phone adds its person to the household's two members the first time it connects.
let memberSync = false;
function ensureMember() {
  const m = shared.members || [];
  if (role === "sitter" || memberSync || !me || m.includes(me) || m.length >= 2 || document.body.classList.contains("console")) return;
  memberSync = true;
  store.setDoc("settings", "main", { members: [...m, me] }).finally(() => (memberSync = false));
}

// =====================================================================
// View: phone vs console, tabs
// =====================================================================
function isConsole() { return document.body.classList.contains("console"); }
function applyView() {
  const pref = ls.get("riley:view", "auto");
  const c = pref === "console" || (pref === "auto" && Math.min(innerWidth, innerHeight) >= 700);
  document.body.classList.toggle("console", c);
  document.body.classList.toggle("display", c && ls.get("riley:display", "") === "1");
  syncDisplay();
  if (store) renderToday();   // the console lists today; the phone shows the Diary
  if (c) return void keepAwake();
  const t = ls.get("riley:tab", "log");   // only when it isn't already showing: a resize (Android's keyboard or address bar) must not reset the page
  if (!TABS.includes(t) || $("#" + t).classList.contains("hidden")) showTab(t);
}
addEventListener("resize", () => ls.get("riley:view", "auto") === "auto" && applyView());
$("#viewToggle").onclick = () => { ls.set("riley:view", "console"); applyView(); };
// Back from console to phone view. On a phone it's immediate; on a tablet or desktop it asks first (the iPad is shared).
$("#phoneView").onclick = () => {
  if (innerWidth >= 700 && !confirm("Switch this device to phone view? Use the monitor button to switch back.")) return;
  ls.set("riley:view", "phone"); applyView();
};
$("#gear").onclick = () => { showTab("settings"); checkReminders(); };   // on the console this opens as an overlay, so the view never switches
$("#settingsDone").onclick = () => showTab("log");
$("#displayToggle").onclick = () => { ls.set("riley:display", isDisplay() ? "" : "1"); applyView(); };

let wakeLock;
async function keepAwake() {
  try { if ("wakeLock" in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request("screen"); wakeLock.onrelease = () => (wakeLock = null); } } catch {}
}
document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && isConsole() && keepAwake());

const TABS = ["log", "today", "train", "health", "photos", "settings", "guide", "profile"];
function showTab(t) {
  if (!TABS.includes(t) || (role === "sitter" && !SITTER_TABS.includes(t))) t = "log";
  ls.set("riley:tab", t);
  for (const id of TABS) $("#" + id).classList.toggle("hidden", id !== t);
  document.querySelectorAll("nav.tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === t));
  scrollTo(0, 0);
  if (t === "guide") renderGuide();
  profShow = false; diaryToEnd = t === "today";
  if (t === "profile") { profEditing = false; renderProfile(); }
  if (t === "today" && store) showDiary(midnight());   // the Diary always opens on today
}
document.querySelectorAll("nav.tabs button").forEach((b) => (b.onclick = () => showTab(b.dataset.tab)));

// =====================================================================
// People
// =====================================================================
const members = () => (shared.members || []).filter(Boolean).slice(0, 2);
function badge(name) {
  const i = members().indexOf(name);
  return `<span class="badge${i >= 0 ? " p" + (i + 1) : ""}" title="${esc(name)}">${esc((name || "?").trim()[0]?.toUpperCase() || "?")}</span>`;
}
const byline = (name) => (name ? `<span class="byline">${badge(name)}${esc(name)}</span>` : "");

// On the shared iPad, ask which of the two people is logging. Phones log as their owner.
function who(title = "Who's logging?") {
  const m = members();
  if (role === "sitter") return Promise.resolve(me);   // a sitter's own device always logs as the name on their invite
  if (!isConsole() || m.length < 2) return Promise.resolve(me || m[0] || "");
  return new Promise((resolve) => {
    const modal = $("#whoModal"), box = $("#whoPeople");
    $("#whoTitle").textContent = title;
    box.innerHTML = "";
    m.forEach((name, i) => {
      const b = document.createElement("button");
      b.textContent = name; b.style.background = `var(--p${i + 1})`;
      b.onclick = () => done(name); box.append(b);
    });
    for (const s of activeSitters()) {   // a sitter whose access is active is a third option on the shared iPad
      const b = document.createElement("button");
      b.textContent = s.name; b.className = "sitterbtn"; b.onclick = () => done(s.name); box.append(b);
    }
    const timer = setTimeout(() => done(null), 15000);
    function done(v) { clearTimeout(timer); modal.classList.add("hidden"); resolve(v); }
    $("#whoCancel").onclick = () => done(null);
    modal.classList.remove("hidden");
  });
}

// =====================================================================
// Logging
// =====================================================================
let toastTimer;
function toast(msg, buttons = [], ms = 5000) {
  document.querySelector(".toast")?.remove(); clearTimeout(toastTimer);
  const el = document.createElement("div"); el.className = "toast";
  const span = document.createElement("span"); span.textContent = msg; el.append(span);
  for (const [label, fn] of buttons) {
    const b = document.createElement("button"); b.textContent = label;
    b.onclick = () => { el.remove(); fn(); }; el.append(b);
  }
  document.body.append(el); toastTimer = setTimeout(() => el.remove(), ms);
}
// Every pop-up gets a cross in its corner. It does what the sheet's own Cancel / Done does (so nothing extra is saved or lost).
document.querySelectorAll(".modal .box").forEach((box) => {
  const x = document.createElement("button"); x.type = "button"; x.className = "sheetX"; x.setAttribute("aria-label", "Close"); x.textContent = "×";
  x.onclick = () => { const own = box.querySelector('[id$="Cancel"], [id$="Done"], .sheetCancel[data-acc]'); if (own) own.click(); else box.closest(".modal").classList.add("hidden"); };
  box.prepend(x);
});
// Change when a just-saved entry happened (the sheets' "Change time" link). Returns the new time, or null if left alone.
async function changeTime(id, ev) {
  const at = await askWhen(`${LABEL[ev.type]} – when?`);
  if (at === null) return null;
  ev.at = at; await store.update("events", id, { at });
  return at;
}
// After a poo (the entry is already saved): a sheet asks how it was. Everything is optional; Done, or walking away (it closes itself
// after 20 s of no taps and keeps whatever was picked), costs nothing. Undo removes the entry.
let pooTimer;
function pooPrompt(id, ev, msg) {
  document.querySelector(".toast")?.remove(); clearTimeout(toastTimer); clearTimeout(pooTimer);
  const sheet = $("#pooSheet"), pick = { shape: "", colour: "" }, note = $("#pooNote");
  const acc = ev.type === "acc_poo";
  $("#pooTitle").textContent = msg;
  $("#pooSub").textContent = acc ? "No telling off. Enzymatic cleaner only. How was it? All optional." : "How was it? All optional.";
  note.value = "";
  const fill = (field, box, map) => {
    box.innerHTML = Object.entries(map).map(([k, v]) => `<button type="button" data-v="${k}" aria-pressed="false">${esc(v)}</button>`).join("");
    box.onclick = (e) => {
      const b = e.target.closest("button"); if (!b) return; arm();
      pick[field] = pick[field] === b.dataset.v ? "" : b.dataset.v;   // tap again to clear
      box.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.v === pick[field])));
    };
  };
  const finish = async (save) => {
    clearTimeout(pooTimer); sheet.classList.add("hidden");
    if (!save) return;
    const patch = {}; const n = note.value.trim().slice(0, 140);
    if (pick.shape) patch.shape = pick.shape; if (pick.colour) patch.colour = pick.colour; if (n) patch.note = n;
    if (Object.keys(patch).length) { await store.update("events", id, patch); toast(`${LABEL[ev.type]} detail saved`, [["Undo", () => store.update("events", id, { shape: "", colour: "", note: "" })]]); }
  };
  const arm = () => { clearTimeout(pooTimer); pooTimer = setTimeout(() => finish(true), 20000); };
  fill("shape", $("#pooShapes"), SHAPES); fill("colour", $("#pooColours"), COLOURS);
  note.oninput = arm;
  $("#pooUndo").onclick = () => { clearTimeout(pooTimer); sheet.classList.add("hidden"); store.remove("events", id); };
  $("#pooDone").onclick = () => finish(true);
  $("#pooTime").onclick = async () => { clearTimeout(pooTimer); await changeTime(id, ev); arm(); };
  sheet.classList.remove("hidden"); arm();
}
const fp = (list = events) => foodPlan({ dailyGrams: shared.dailyGrams, treatGrams: shared.treatGrams, treatPct: shared.treatPct, mealsPerDay: shared.mealsPerDay, events: list });
const portion = () => fp().portion;

// Same thing logged in the last 10 minutes (often by the other person)? Ask first. Resolves to true to go ahead.
function okToLog(type, at, by, rows = events) {
  const e = recentRepeat(rows, type, at, by); if (!e) return Promise.resolve(true);
  return new Promise((resolve) => {
    const modal = $("#dupModal"), mins = Math.round((Date.now() - e.at) / MIN), flip = e.type !== type;
    const whoBy = !isConsole() && e.by === me ? "you" : e.by;
    $("#dupTitle").textContent = flip ? `Log “${LABEL[type]}” too?` : "Log it twice?";
    $("#dupText").textContent = `${LABEL[e.type]} was logged ${whoBy ? `by ${whoBy} ` : ""}${mins < 1 ? "just now" : mins <= 60 ? `${mins} min ago` : `at ${hm(e.at)}`}.`;
    $("#dupYes").textContent = flip ? `Log “${LABEL[type]}”` : "Log it again";
    const timer = isConsole() ? setTimeout(() => done(false), 15000) : 0;   // the wall iPad never stays stuck on a question
    function done(v) { clearTimeout(timer); modal.classList.add("hidden"); if (!v) toast("Not logged"); resolve(v); }
    $("#dupCancel").onclick = () => done(false); $("#dupYes").onclick = () => done(true);
    modal.classList.remove("hidden");
  });
}
async function log(type, at = Date.now(), grams, checked = false) {
  if (!checked && type !== "treat" && !(await okToLog(type, at))) return;
  const by = await who(`${LABEL[type]} – who's logging?`);
  if (by === null) return;
  if (type === "treat" && !(await okToLog(type, at, by))) return;   // needs to know who is logging
  const ev = { type, at, by };
  if (store.user()) ev.byUid = store.user().uid;   // lets a sitter edit or undo only their own entries
  if (type === "meal") { const g = grams !== undefined ? grams : portion(); if (g > 0) ev.grams = g; }
  if (type === "treat") ev.grams = grams !== undefined ? grams : TREAT_STEP;
  const id = await store.add("events", ev);
  navigator.vibrate?.(30);
  const undo = ["Undo", () => store.remove("events", id)];
  const when = Date.now() - at > MIN ? ` at ${hm(at)}` : "";
  if (type === "acc_poo") pooPrompt(id, ev, `Logged${when} · no telling off. Enzymatic cleaner only`);
  else if (type.startsWith("acc_")) toast(`Logged${when} · no telling off. Enzymatic cleaner only`, [undo], 8000);
  else if (type === "out") toast(`Logged${when} · supervise, try again in 10–15 min`, [undo], 8000);
  else if (type === "meal" && grams === undefined) mealFollowUp(id, ev, undo);
  else if (type === "meal") toast(`Meal${ev.grams ? ` · ${ev.grams} g` : ""} logged${when}`, [undo], 5000);
  else if (type === "treat") toast(`Treat · ${ev.grams} g${when}`, [undo, ...[10, 20].map((g) => [`${g} g`, () => store.update("events", id, { grams: g })])], 6000);
  else if (isPoo(type)) pooPrompt(id, ev, `${LABEL[type]} logged${when}`);
  else toast(`${LABEL[type]} logged${when}`, [undo]);
}

// ---------- when did it happen? ----------
// Events older than the 10-day window the app loads would vanish, so stop a little short of it.

// "HH:MM" → today at that time; if that's still ahead of us, it must have been yesterday.
function timeToday(v) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(v || ""); if (!m) return null;
  const d = new Date(); d.setHours(+m[1], +m[2], 0, 0);
  if (d.getTime() > Date.now()) d.setDate(d.getDate() - 1);
  return d.getTime();
}
// Resolves to a timestamp, or null if cancelled.
function askWhen(title) {
  return new Promise((resolve) => {
    const modal = $("#whenModal"), pick = $("#whenPick"), time = $("#whenTime");
    $("#whenTitle").textContent = title;
    pick.classList.add("hidden");
    const finish = (v) => { modal.classList.add("hidden"); resolve(v); };
    const opened = Date.now();   // a double tap on the log button must not land on a time in the sheet
    $("#whenGrid").onclick = (e) => {
      const b = e.target.closest("button"); if (!b || Date.now() - opened < 350) return;
      if (b.dataset.min === "pick") { time.value = hm(Date.now()); pick.classList.remove("hidden"); time.focus(); return; }
      finish(Date.now() - +b.dataset.min * MIN);
    };
    $("#whenSet").onclick = () => { const at = timeToday(time.value); if (at !== null) finish(at); };
    $("#whenCancel").onclick = () => finish(null);
    modal.classList.remove("hidden");
  });
}

// Edit an existing entry's time (and grams, for meals). Keeps the entry on its original day.
// With no `id` it is a new entry for that day (the Diary's "Add something missed"): `at` is the day's midnight and the time starts empty.
function editEntry(ev) {
  const modal = $("#editModal"), err = $("#editErr"), isMeal = ev.type === "meal" || ev.type === "treat", isNew = !ev.id;
  $("#editTitle").textContent = `${LABEL[ev.type] || ev.type}${isNew ? ` – ${dayName(ev.at)}` : ""}`;
  $("#editTime").value = isNew ? "" : hm(ev.at);
  $("#editSave").textContent = isNew ? "Add" : "Save";
  $("#editGramsWrap").classList.toggle("hidden", !isMeal);
  $("#editGrams").value = ev.grams ?? (ev.type === "treat" ? TREAT_STEP : portion()) ?? "";
  const poo = isPoo(ev.type), pick = { shape: ev.shape || "", colour: ev.colour || "" };
  $("#editPoo").classList.toggle("hidden", !poo);
  $("#editNote").value = ev.note || "";
  for (const [field, box] of [["shape", $("#editShape")], ["colour", $("#editColour")]]) {
    box.innerHTML = Object.entries(field === "shape" ? SHAPES : COLOURS)
      .map(([k, v]) => `<button type="button" data-v="${k}" aria-pressed="${pick[field] === k}">${esc(v)}</button>`).join("");
    box.onclick = (e) => {
      const b = e.target.closest("button"); if (!b) return;
      pick[field] = pick[field] === b.dataset.v ? "" : b.dataset.v;   // tap again to clear
      box.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.v === pick[field])));
    };
  }
  err.classList.add("hidden");
  const close = () => modal.classList.add("hidden");
  const fail = (msg) => { err.textContent = msg; err.classList.remove("hidden"); };
  $("#editCancel").onclick = close;
  $("#editSave").onclick = async () => {
    const m = /^(\d{1,2}):(\d{2})$/.exec($("#editTime").value); if (!m) return fail("Pick a time");
    const d = new Date(ev.at); d.setHours(+m[1], +m[2], 0, 0);
    const at = d.getTime(), patch = {};
    if (at > Date.now()) return fail("That time hasn't happened yet");
    if (at !== ev.at) patch.at = at;
    if (isMeal) {
      const g = Math.round(+$("#editGrams").value);
      if (!(g >= 0 && g < 2000)) return fail("Grams should be between 0 and 1999");
      if (g !== ev.grams) patch.grams = g;
    }
    if (poo) {
      const note = $("#editNote").value.trim().slice(0, 140);
      if (pick.shape !== (ev.shape || "")) patch.shape = pick.shape;
      if (pick.colour !== (ev.colour || "")) patch.colour = pick.colour;
      if (note !== (ev.note || "")) patch.note = note;
    }
    close();
    if (isNew) return addPast({ type: ev.type, at, ...(patch.grams ? { grams: patch.grams } : {}), ...Object.fromEntries(["shape", "colour", "note"].filter((k) => patch[k]).map((k) => [k, patch[k]])) });
    if (!Object.keys(patch).length) return;
    await store.update("events", ev.id, patch);
    if (patch.at) diaryReveal(ev.id);
  };
  modal.classList.remove("hidden");
}

// Save something missed on a past day, with the same checks as logging it live.
async function addPast(ev) {
  const rows = diaryStop && Array.isArray(diaryOld) ? diaryOld : events;
  if (ev.type !== "treat" && !(await okToLog(ev.type, ev.at, undefined, rows))) return;
  const by = await who(`${LABEL[ev.type]} – who's logging?`); if (by === null) return;
  if (ev.type === "treat" && !(await okToLog(ev.type, ev.at, by, rows))) return;
  ev.by = by;
  if (store.user()) ev.byUid = store.user().uid;
  const id = await store.add("events", ev);
  diaryReveal(id);
  toast(`${LABEL[ev.type]} added · ${dayName(ev.at)} ${hm(ev.at)}`, [["Undo", () => store.remove("events", id)]]);
}

// Every log button asks when it happened first (#104): people are rarely free to log at that moment. "Just now" is the first choice.
let accAt = null;  // the time chosen for an accident, while its sheet asks what happened
$("#actions").onclick = async (e) => {
  const t = e.target.closest(".act")?.dataset.type; if (!t) return;
  if (t === "accident") {
    const at = await askWhen("Accident – when?");
    if (at !== null) { accAt = at; $("#accSheet").classList.remove("hidden"); }
    return;
  }
  const type = t === "nap" ? (isAsleep() ? "wake" : "sleep") : t;
  const at = await askWhen(`${LABEL[type]} – when?`);
  if (at !== null) log(type, at);
};
$("#accSheet").onclick = (e) => {
  const v = e.target.closest("[data-acc]")?.dataset.acc; if (v === undefined) return;
  $("#accSheet").classList.add("hidden");
  const at = accAt ?? Date.now(); accAt = null;
  if (v) log(v, at);
};

// =====================================================================
// Derived state
// =====================================================================
const last = (...types) => { for (let i = events.length - 1; i >= 0; i--) if (types.includes(events[i].type)) return events[i]; };
const isAsleep = () => last("sleep", "wake")?.type === "sleep";
const midnight = (ms = Date.now()) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
const today = () => events.filter((e) => e.at >= midnight());
const dayKey = (ms) => new Date(ms).toLocaleDateString("en-CA");
const hm = (t) => new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const fmtDay = (t) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const dob = () => new Date((shared.birthDate || defaults.birthDate) + "T00:00").getTime();
const arrival = () => (shared.arrivalDate ? new Date(shared.arrivalDate + "T00:00").getTime() : 0);
const weekAt = (ms) => Math.floor((ms - dob()) / WEEK);


// ---------- coach ----------
function suggestions() {
  return coach({
    now: Date.now(), name: shared.dogName, dob: dob(), arrival: arrival(), size: shared.adultSize,
    mealsPerDay: +shared.mealsPerDay || 4, dailyGrams: +shared.dailyGrams || 0, treatGrams: treatGramsOf(shared), gramsSetWeight: shared.gramsSetWeight,
    weeIntervalMin: +shared.weeIntervalMin || 60, intervals: shared.intervals,
    events, weights, treatments, training, dismissed: shared.dismissed,
  });
}
function tipCard(s, compact = false) {
  const el = document.createElement("div");
  el.className = "tip " + s.level;
  const src = s.source?.url ? `<a href="${esc(s.source.url)}" target="_blank" rel="noopener">${esc(s.source.name)}</a>` : esc(s.source?.name || "");
  const LEVEL = { do: "To do", soon: "Soon", info: "Good to know" };
  const cut = s.body.search(/[.!?](\s|$)/), first = cut > 0 && !compact ? s.body.slice(0, cut + 1) : s.body, rest = first.length < s.body.length;
  el.innerHTML = `<div class="tiptitle"><h3>${esc(s.title)}</h3><span class="tag ${esc(s.level)}">${LEVEL[s.level] || ""}</span></div><p>${esc(first)}</p>` + (rest ? `<button class="moretip" aria-expanded="false">More</button>` : "") + (compact ? "" :
    `<div class="foot"><span class="src">${src}</span>
      ${s.action ? `<button class="btn small act-btn">${esc(s.action.label)}</button>` : ""}
      <button class="later">${s.level === "info" ? "Got it" : "Not now"}</button></div>`);
  const mt = el.querySelector(".moretip");
  if (mt) mt.onclick = () => { const open = mt.getAttribute("aria-expanded") !== "true"; el.querySelector("p").textContent = open ? s.body : first; mt.textContent = open ? "Less" : "More"; mt.setAttribute("aria-expanded", open); };
  if (!compact) {
    el.querySelector(".later").onclick = () => dismiss(s.id, s.level === "info" ? 3650 : 1);
    const ab = el.querySelector(".act-btn");
    if (ab) ab.onclick = async () => {
      if (s.action.patch) { await store.setDoc("settings", "main", s.action.patch); toast("Updated"); dismiss(s.id, 3650); }
      if (s.action.tab) showTab(s.action.tab);
    };
  }
  return el;
}
const dismiss = (id, days) => store.setDoc("settings", "main", { dismissed: { [id]: Date.now() + days * DAY } });

// Training tips show on Train and the top tip on the console. Health has no tips (issue #83).
function renderCoach() {
  const all = suggestions(), trainList = all.filter((s) => s.area === "training");
  const tr = $("#coachTrain"); tr.innerHTML = "";
  trainList.forEach((s) => tr.append(tipCard(s)));
  const dot = (tab, on) => document.querySelector(`nav.tabs [data-tab="${tab}"]`).classList.toggle("dot", on);
  dot("train", trainList.some((s) => s.level === "do"));
  const top = all.find((s) => s.level === "do" && s.area !== "prep") || all.find((s) => s.level === "soon");
  const tip = $("#consoleTip"); tip.innerHTML = "";
  if (top) tip.append(tipCard(top, true));
}

// =====================================================================
// Suggested routine (routine.js): the day from wake-up to bed, adjusted to what has been logged.
// Phone: the Day view on the home page (tick things off, which logs the real entry). Console: the next two blocks.
// =====================================================================
const ROUTINE_ICON = { out: "🚪", meal: "🍽️", train: "🎯", play: "🎾", walk: "🦮", nap: "😴", bed: "🌙" };
const TICKABLE = ["out", "meal", "nap", "train", "play", "walk"];
function routineHint(b) {
  const g = b.kind === "meal" && portion() ? `${portion()} g` : "";
  return [g, b.hint].filter(Boolean).join(" · ");
}
const planNow = (now = Date.now()) => dayPlan({ now, dob: dob(), wake: shared.wakeTime || "06:30", bed: shared.bedtime || "22:00", mealsPerDay: +shared.mealsPerDay || 0,
  weeIntervalMin: +shared.weeIntervalMin || 60, events, walksFrom: shared.walksFrom ? new Date(shared.walksFrom + "T00:00").getTime() : null,
  custom: shared.routineTimes });
function renderRoutine() {
  const now = Date.now();
  if (!$("#dayList")) return;
  const p = planNow(now);
  const nextUp = p.blocks.filter((b) => (b.until || b.at) >= now - 5 * 6e4 && !b.done);
  $("#consoleRoutine").innerHTML = nextUp.slice(0, 2).map((b) => `<div class="rrow"><span class="t">${hm(b.at)}</span><span class="ic" aria-hidden="true">${ROUTINE_ICON[b.kind] || ""}</span>
    <span class="what">${esc(b.title)}${routineHint(b) ? `<small>${esc(routineHint(b))}</small>` : ""}</span></div>`).join("");
  if (logView !== "day" || isConsole()) return;
  if (dayDraft) return;   // while editing, the list belongs to the editor (it must not be redrawn under your fingers)
  $("#dayEdit").classList.remove("hidden"); $("#dayCancel").classList.add("hidden"); $("#dayEdit").textContent = "Edit times";
  $("#dayMeta").textContent = p.custom ? "Your times" : `${p.stage} · awake about ${p.awakeMins} min`;
  const list = $("#dayList"); list.innerHTML = "";
  const nowAt = p.blocks.findIndex((b) => b.at > now), first = nextUp.find((b) => TICKABLE.includes(b.kind));
  let hour = -1;
  const marker = () => { const m = document.createElement("div"); m.className = "dnow"; m.textContent = `Now ${hm(now)}`; list.append(m); };
  p.blocks.forEach((b, i) => {
    if (i === nowAt) marker();
    const hr = new Date(b.at).getHours();
    if (hr !== hour) { hour = hr; const hd = document.createElement("div"); hd.className = "dhour"; hd.textContent = `${String(hr).padStart(2, "0")}:00`; list.append(hd); }
    const row = document.createElement("div"); row.className = "drow" + (b.done ? " done" : "") + (b === first ? " next" : "");
    const hint = routineHint(b);
    row.innerHTML = `<span class="t">${hm(b.at)}</span><span class="ic" aria-hidden="true">${ROUTINE_ICON[b.kind] || ""}</span>
      <span class="what">${esc(b.title)}${hint ? `<small>${esc(hint)}</small>` : ""}</span>`;
    if (TICKABLE.includes(b.kind)) {
      const t = document.createElement("button"); t.className = "dtick"; t.textContent = b.done ? "✓" : "";
      t.setAttribute("role", "checkbox"); t.setAttribute("aria-checked", b.done ? "true" : "false"); t.setAttribute("aria-label", `${b.title} at ${hm(b.at)}`);
      t.onclick = () => dayTick(b);
      const sleeping = b.kind === "nap" && b.done && isAsleep() && b.eventId && b.eventId === last("sleep", "wake")?.id;
      if (sleeping) { const w = document.createElement("button"); w.className = "dwoke"; w.textContent = "Woke up"; w.onclick = () => log("wake"); row.append(w); }
      row.append(t);
    } else { const g = document.createElement("span"); g.className = "dgap"; row.append(g); }
    list.append(row);
  });
  if (nowAt < 0) marker();
}
// ---- Edit the day: what to show, how many of each, when the day starts, and the time of every item ----
let dayDraft = null, dayStart = "06:30";
const DEFAULT_COUNT = () => ({ out: 10, meal: Math.max(1, +shared.mealsPerDay || 4), nap: 4, train: 2, play: 3, walk: 1, bed: 1 });
const MAX_COUNT = { out: 24, meal: 8, nap: 10, train: 8, play: 8, walk: 6, bed: 1 };
const draftBed = () => dayDraft.find((x) => x.kind === "bed")?.at || shared.bedtime || "22:00";
const sortDraft = () => dayDraft.sort((a, b) => a.at.localeCompare(b.at));
function renderDayEdit() {
  const list = $("#dayList"); list.innerHTML = "";
  $("#dayMeta").textContent = "Choose what shows, how many, and when";
  $("#dayEdit").textContent = "Save"; $("#dayCancel").classList.remove("hidden");
  const start = document.createElement("div"); start.className = "dkind";
  start.innerHTML = `<div class="dk-head"><b>Start of the day</b><input type="time" step="600" id="dayStartIn" value="${esc(dayStart)}" aria-label="Start of the day"></div>
    <p class="muted dk-note">Moving it moves the day's times with it. Bedtime stays put.</p>`;
  list.append(start);
  start.querySelector("input").onchange = (e) => { if (!e.target.value) return; const v = snap(e.target.value); dayDraft = withStart(dayDraft, dayStart, v, draftBed()); dayStart = v; renderDayEdit(); };
  for (const kind of KIND_ORDER) {
    const items = dayDraft.filter((x) => x.kind === kind), on = items.length > 0, card = document.createElement("div");
    card.className = "dkind" + (on ? "" : " off");
    card.innerHTML = `<div class="dk-head"><b>${esc(KIND_LABEL[kind])}</b><button class="dk-switch" role="switch" aria-checked="${on}" aria-label="Show ${esc(KIND_LABEL[kind])}"><i></i></button></div>`;
    if (on) {
      if (kind !== "bed") {
        const row = document.createElement("div"); row.className = "fctl";
        row.innerHTML = `<span class="flab">How many a day</span><button class="step" aria-label="Fewer">−</button><b class="fval">${items.length}</b><button class="step" aria-label="More">+</button>`;
        const [less, more] = row.querySelectorAll(".step");
        less.disabled = items.length <= 1; more.disabled = items.length >= MAX_COUNT[kind];
        less.onclick = () => { dayDraft = withCount(dayDraft, kind, items.length - 1, dayStart, draftBed()); renderDayEdit(); };
        more.onclick = () => { dayDraft = withCount(dayDraft, kind, items.length + 1, dayStart, draftBed()); renderDayEdit(); };
        card.append(row);
      }
      const times = document.createElement("div"); times.className = "dtimes";
      items.forEach((x, i) => {
        const inp = document.createElement("input"); inp.type = "time"; inp.step = 600; inp.value = x.at; inp.setAttribute("aria-label", `${KIND_LABEL[kind]} ${i + 1}${x.title ? ` – ${x.title}` : ""}`);
        inp.onchange = () => { if (inp.value) { x.at = snap(inp.value); sortDraft(); renderDayEdit(); } };
        times.append(inp);
      });
      card.append(times);
    }
    card.querySelector(".dk-switch").onclick = () => {
      dayDraft = withCount(dayDraft, kind, on ? 0 : Math.min(MAX_COUNT[kind], DEFAULT_COUNT()[kind]), dayStart, draftBed());
      renderDayEdit();
    };
    list.append(card);
  }
  const save = document.createElement("button"); save.className = "btn"; save.style.cssText = "width:100%;min-height:48px;margin-top:4px"; save.textContent = "Save the day";
  save.onclick = () => $("#dayEdit").click(); list.append(save);
  const reset = document.createElement("button"); reset.className = "btn ghost"; reset.style.cssText = "width:100%;margin-top:8px"; reset.textContent = "Reset to suggested";
  reset.onclick = async () => {
    if (!confirm("Go back to the suggested day?")) return;
    dayDraft = null; await store.setDoc("settings", "main", { routineTimes: [] }); toast("Back to the suggested day"); renderRoutine();
  };
  list.append(reset);
}
$("#dayEdit").onclick = async () => {
  if (!dayDraft) { dayStart = snap(shared.wakeTime || "06:30"); dayDraft = toTemplate(planNow().blocks); sortDraft(); renderDayEdit(); return; }
  const out = dayDraft.map((x) => ({ ...x, title: (x.title || "").trim() || KIND_TITLE[x.kind] }));
  if (!out.length) { toast("Show at least one thing, or use Reset to suggested"); return; }
  const patch = { routineTimes: out, wakeTime: dayStart }, bed = dayDraft.find((x) => x.kind === "bed");
  if (bed) patch.bedtime = bed.at;
  dayDraft = null;
  await store.setDoc("settings", "main", patch);
  toast("Day saved"); renderRoutine();
};
$("#dayCancel").onclick = () => { dayDraft = null; renderRoutine(); };

// What happened on a trip outside: resolves to "wee" | "poo" | "out", or null if cancelled.
function askOutcome() {
  return new Promise((resolve) => {
    const modal = $("#outModal"), done = (v) => { modal.classList.add("hidden"); resolve(v); };
    $("#outGrid").onclick = (e) => { const t = e.target.closest("button")?.dataset.t; if (t) done(t); };
    $("#outCancel").onclick = () => done(null);
    modal.classList.remove("hidden");
  });
}
// How much did he eat? Shows today's target, what has been fed and what is left. Resolves to grams (0 = not recorded) or null if cancelled.
// After a Meal tap (already saved with the usual portion): ask how much he actually ate. Skipping keeps what was saved.
async function mealFollowUp(id, ev, undo) {
  const g = await askMeal({ id, ev });
  if (g !== null && g !== (ev.grams || 0)) { ev.grams = g; await store.update("events", id, { grams: g }); }
  toast(`Meal${ev.grams ? ` · ${ev.grams} g` : ""} logged${Date.now() - ev.at > MIN ? ` at ${hm(ev.at)}` : ""}`, [undo], 5000);
}
function askMeal(fix) {
  return new Promise((resolve) => {
    const modal = $("#mealModal"), input = $("#mealG"), after = $("#mealAfter");
    const p = fp(events.filter((e) => e.id !== fix?.id)), usual = p.portion, target = p.mealBudget, fed = p.meals, left = p.mealsLeft;
    $("#mealStats").innerHTML = target
      ? [["Target", `${target} g`], ["Fed", `${fed} g`], ["Left", `${left} g`]].map(([l, v]) => `<span class="chip">${l} <b>${v}</b></span>`).join("")
      : `<span class="chip">Fed today <b>${fed} g</b></span>`;
    input.value = fix ? (fix.ev.grams ?? "") : usual ? (target && left && left < usual ? left : usual) : "";
    $("#mealCancel").textContent = fix ? "Skip" : "Cancel";
    const tb = $("#mealTime"); tb.classList.toggle("hidden", !fix);
    tb.onclick = () => changeTime(fix.id, fix.ev);
    const q = $("#mealQuick"); q.innerHTML = "";
    for (const [label, g] of [["Usual", usual], ["Half", Math.round(usual / 2)]]) if (g) { const b = document.createElement("button"); b.type = "button"; b.textContent = `${label} · ${g} g`; b.onclick = () => { input.value = g; upd(); }; q.append(b); }
    const upd = () => {
      const v = +input.value || 0;
      after.textContent = !p.limit ? "Set the daily limit on the Log screen to see a target." : target - fed - v >= 0 ? `${target - fed - v} g of meals left after this one` : `${fed + v - target} g over today's meal share`;
    };
    input.oninput = upd; upd();
    const done = (v) => { modal.classList.add("hidden"); resolve(v); };
    $("#mealCancel").onclick = () => done(null);
    $("#mealSave").onclick = () => done(Math.max(0, Math.round(+input.value || 0)));
    modal.classList.remove("hidden"); input.focus();
  });
}
// Food card on Log: one daily limit, a bar for what is left, and the meals / treats split. Taps update at once and save after a pause.
let foodSave, foodPending = {};
function setFood(patch) {
  Object.assign(shared, patch); Object.assign(foodPending, patch); renderFood(); render();
  clearTimeout(foodSave);
  foodSave = setTimeout(() => {
    const out = foodPending; foodPending = {};
    if ("dailyGrams" in out) { out.gramsSetWeight = weights.length ? weights[weights.length - 1].kg : null; out.gramsSetAt = Date.now(); }
    store.setDoc("settings", "main", out);
  }, 700);
}
function renderFood(f = fp()) {
  const el = $("#foodBody"); if (!el || $("#foodSheet").classList.contains("hidden")) return;
  const owner = role !== "sitter", name = esc(shared.dogName || "Riley");
  const head = !f.limit ? `Set ${name}'s daily limit` : f.over > 0 ? `${f.over} g over today` : `${f.left} g left today`;
  const bar = (v, max) => `<div class="fbar"><i style="width:${max ? Math.min(100, Math.round((v / max) * 100)) : 0}%"></i></div>`;
  el.innerHTML = `<div class="fhead"><b>${head}</b><span class="muted">${f.limit ? `${f.eaten} of ${f.limit} g` : "grams a day"}</span></div>
    <div class="fbar big${f.over > 0 ? " over" : ""}"><i style="width:${Math.round(f.share * 100)}%"></i></div>
    ${f.limit ? `<div class="fsplit"><div><span>Meals <b>${f.meals}</b> of ${f.mealBudget} g</span>${bar(f.meals, f.mealBudget)}</div>
      ${f.treatBudget ? `<div><span>Treats <b>${f.treats}</b> of ${f.treatBudget} g</span>${bar(f.treats, f.treatBudget)}</div>` : `<div><span>Treats <b>${f.treats}</b> g</span></div>`}</div>` : ""}
    ${owner ? `<div class="fctl"><span class="flab">Daily limit</span>
        <button class="step" data-f="limit" data-d="-1" aria-label="Less food">−</button><b class="fval">${f.limit || "–"}${f.limit ? " g" : ""}</b><button class="step" data-f="limit" data-d="1" aria-label="More food">+</button></div>
      <div class="fctl"><span class="flab">Treats a day</span>
        <button class="step" data-f="pct" data-d="-1" aria-label="Fewer treat grams">−</button><b class="fval">${f.treatBudget} g</b><button class="step" data-f="pct" data-d="1" aria-label="More treat grams">+</button></div>` : ""}`;
  el.querySelectorAll(".step").forEach((b) => b.onclick = () => {
    const d = +b.dataset.d, cur = fp();
    if (b.dataset.f === "limit") { const limit = cleanLimit(cur.limit + d * LIMIT_STEP); setFood({ dailyGrams: limit, treatGrams: cleanTreat(cur.treatBudget, limit) }); }
    else setFood({ treatGrams: cleanTreat(cur.treatBudget + d * TREAT_BUDGET_STEP, cur.limit) });
  });
}
const openFood = () => { $("#foodSheet").classList.remove("hidden"); renderFood(); };
$("#tMeal").onclick = openFood;
$("#tMeal").onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openFood(); } };
$("#foodDone").onclick = () => $("#foodSheet").classList.add("hidden");
// A tick logs the real entry, so the timeline, counts and reminders stay in step.
async function dayTick(b) {
  if (b.done) return dayUntick(b);
  if (b.kind === "out") { const t = await askOutcome(); return t && log(t); }
  if (b.kind === "meal") { if (!(await okToLog("meal", Date.now()))) return; const g = await askMeal(); return g === null ? undefined : log("meal", Date.now(), g, true); }
  if (b.kind === "nap") return log(isAsleep() ? "wake" : "sleep");
  return log(b.kind === "walk" ? "walk" : "play");
}
async function dayUntick(b) {
  const ev = events.find((e) => e.id === b.eventId); if (!ev) return;
  await store.remove("events", ev.id);
  const { id, ...rest } = ev;
  toast(`${LABEL[ev.type] || "Entry"} removed`, [["Undo", () => store.add("events", rest)]]);
}
let logView = ls.get("riley:logView", "log") === "day" ? "day" : "log";
function setLogView(v) {
  logView = v; ls.set("riley:logView", v);
  $("#log").classList.toggle("day", v === "day");
  document.querySelectorAll("#logSeg button").forEach((b) => { const on = b.dataset.v === v; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
  renderRoutine();
  if (v === "day" && !isConsole()) $("#dayList .dnow")?.scrollIntoView({ block: "center" });
}
$("#logSeg").onclick = (e) => { const b = e.target.closest("button"); if (b) setLogView(b.dataset.v); };
setLogView(logView);

// =====================================================================
// Main render
// =====================================================================
function render() {
  if (!store) return;
  const now = Date.now(), name = shared.dogName || "Riley";
  document.title = name;
  $("#dogName").textContent = name;
  $("#age").textContent = ageText(false);
  $("#clock").textContent = new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  const h = new Date().getHours();
  document.documentElement.classList.toggle("night", isConsole() && (h >= 22 || h < 6));

  const asleep = isAsleep();

  // Wee, poo and sleep: when it last happened, then today so far
  const c = countsIn(events, midnight(), now + 1), // the last time is the figure, the tally is the small line
    tally = (e, n, indoors) => (!e ? "Not logged yet" : `${e.at < midnight() ? `${dayName(e.at)} · ` : ""}${n} today${indoors ? ` · ${indoors} indoors` : ""}`);
  const tile = (id, big, sub, label) => { $(id + " .big").textContent = big; $(id + " .sub").textContent = sub; if (label) $(id + " .label").textContent = label; };
  const lw = last("wee", "acc_wee"), lp = last("poo", "acc_poo");
  tile("#tWee", lw ? hm(lw.at) : "–", tally(lw, c.wee, c.weeIn));
  tile("#tPoo", lp ? hm(lp.at) : "–", tally(lp, c.poo, c.pooIn));
  const nap = last("sleep", "wake");
  tile("#tSleep", nap ? hm(nap.at) : "–", nap ? `${duration(c.sleepMs)} asleep today` : "Not logged yet", nap ? `${asleep ? "Asleep" : "Awake"} since` : "Sleep");

  // Meals + grams
  const n = Math.max(1, +shared.mealsPerDay || 4), meals = today().filter((e) => e.type === "meal");
  const food = fp();
  $("#tMeal .big").textContent = `${meals.length} of ${n}`;
  $("#tMeal .meals").innerHTML = Array.from({ length: n }, (_, i) => `<span class="${i < meals.length ? "on" : ""}"></span>`).join("");
  $("#tMeal .sub").textContent = food.limit ? (food.over > 5 ? `${food.over} g over today` : `${food.left} g left today`) : "Set daily limit";
  $("#tMeal").className = "tile" + (meals.length > n || food.over > 5 ? " warn" : "");
  renderFood(food);

  const nb = $("#napBtn"); nb.querySelector("use").setAttribute("href", asleep ? "#i-sun" : "#i-moon"); nb.lastElementChild.textContent = asleep ? "Woke up" : "Nap"; nb.classList.toggle("woke", asleep);

  $("#nudge").classList.add("hidden");   // the tiles say how today is going; the old banner and routine steps are gone (they live in the sitter guide)

  // Photo of the day
  const todayPhoto = photos.find((p) => p.day === dayKey(now));
  $("#photoNudge").classList.toggle("hidden", !!todayPhoto || h < 8 || now < arrival());
  const latest = photos[photos.length - 1];
  const av = $("#hdrPhoto");
  if (latest?.thumb) { if (av.src !== latest.thumb) av.src = latest.thumb; av.classList.remove("hidden"); } else av.classList.add("hidden");

  renderToday(); renderRoutine(); renderCoach(); renderUpcoming(); renderPooDiary(); renderCues(); renderGuide(); renderProfile(); renderAway();
  fitCarousel();
}

function ageText(withArrival = true) {
  const days = Math.floor((Date.now() - dob()) / DAY);
  if (isNaN(days) || days < 0) return "";
  const w = Math.floor(days / 7), d = days % 7, pl = (n, s) => `${n} ${s}${n === 1 ? "" : "s"}`;
  let t = days < 7 ? `${pl(days, "day")} old` : days < 7 * 26 ? `${pl(w, "week")}${d ? " " + pl(d, "day") : ""} old` : `${Math.floor(days / 30.44)} months old`;
  const arr = arrival();
  if (withArrival && arr && Date.now() < arr) t += ` · home in ${Math.ceil((arr - Date.now()) / DAY)} days`;
  return t;
}

const PENCIL = `<svg class="pen" role="img" aria-label="Edit"><use href="#i-pencil"/></svg>`;
// One logged entry as a row: time, what, who, delete. Tapping it edits it (a sitter only their own).
function eventRow(e) {
  const row = document.createElement("div"); row.className = "row";
  const isMeal = e.type === "meal" || e.type === "treat", detail = isPoo(e.type) ? pooDetail(e) : "";
  const mine = role !== "sitter" || e.byUid === store.user()?.uid;
  row.innerHTML = `<span class="t">${hm(e.at)}</span>
    <button class="what">${esc(LABEL[e.type] || e.type)}${isMeal && e.grams ? ` · ${e.grams} g` : ""}${mine && detail ? `<small>${esc(detail)}</small>` : ""}${mine ? PENCIL : ""}</button>
    ${byline(e.by)}<button class="x" aria-label="Delete">×</button>`;
  const what = row.querySelector(".what"), x = row.querySelector(".x");
  if (mine) {
    what.onclick = () => editEntry(e);
    x.onclick = () => confirm(`Delete "${LABEL[e.type]}" at ${hm(e.at)}?`) && store.remove("events", e.id);
  } else { what.disabled = true; x.remove(); }
  return row;
}
function renderToday() {
  if (!isConsole()) return renderDiary();
  const t = today().filter((e) => e.type !== "note"), tl = $("#timeline"); tl.innerHTML = "";
  if (!t.length) { tl.innerHTML = `<div class="empty">Nothing logged yet today</div>`; return; }
  [...t].reverse().forEach((e) => tl.append(eventRow(e)));
}

// ---- Diary (phone): a day in blocks, one per meal (day.js). Days older than the live window are loaded when opened. ----
let diaryDay = null, diaryOld = null, diaryStop = null;   // midnight of the day shown (null = today); its events once loaded; how to stop listening
const diaryOpen = new Set();
let diaryToEnd = false;   // today was just opened: stay at its newest entry (the log may still be loading) until the page is touched
history.scrollRestoration = "manual";   // a reload must not put the old scroll position back
for (const t of ["pointerdown", "wheel", "keydown"]) addEventListener(t, () => (diaryToEnd = false), { capture: true, passive: true });
let diaryShow = null;   // an entry just added or moved: its card opens on the next draw
const diaryReveal = (id) => { diaryShow = id; if (store) renderToday(); };
const dayName = (ms) => (midnight(ms) === shiftDay(midnight(), -1) ? "Yesterday" : new Date(ms).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }));
const shiftDay = (ms, n) => { const d = new Date(ms); d.setDate(d.getDate() + n); return d.getTime(); };
function showDiary(day) {
  diaryStop?.(); diaryStop = null; diaryOld = null; diaryOpen.clear();
  diaryDay = day >= midnight() ? null : day;
  diaryToEnd = diaryDay === null; if (!diaryToEnd) scrollTo(0, 0);   // a past day starts at its summary
  if (diaryDay !== null && shiftDay(diaryDay, -1) < liveSince)   // the day before too, for a sleep that crossed midnight
    diaryStop = store.subscribe("events", (rows) => { diaryOld = rows || "error"; renderDiary(); }, shiftDay(diaryDay, -1), shiftDay(diaryDay, 1));
  renderDiary();
}
function renderDiary() {
  drawDiary();
  if (!diaryToEnd || document.body.classList.contains("loading") || $("#today").classList.contains("hidden")) return;
  scrollTo(0, document.documentElement.scrollHeight);
}
// Notes of the day: its own box under the day's entries. Who wrote it, never a time.
function renderNotes(rows, from, end) {
  const box = $("#dNotes"); box.classList.toggle("hidden", !Array.isArray(rows)); if (!Array.isArray(rows)) return;
  const list = $("#dNoteList"), notes = notesIn(rows, from, end); list.innerHTML = "";
  if (!notes.length) list.innerHTML = `<div class="row muted">No notes yet</div>`;
  for (const n of notes) {
    const mine = role !== "sitter" || n.byUid === store.user()?.uid, row = document.createElement("div"); row.className = "row";
    row.innerHTML = `<button class="what"${mine ? "" : " disabled"}><span class="ntext">${esc(n.note)}</span>${mine ? PENCIL : ""}</button>${byline(n.by)}`;
    if (mine) row.querySelector(".what").onclick = () => noteSheet(n);
    list.append(row);
  }
}
// Write a note for a day (`{ day }` = its midnight, or null for today), or change one (it has an `id`).
async function noteSheet(n) {
  const isNew = !n.id, by = isNew ? await who("Note – who's writing?") : n.by; if (by === null) return;
  const modal = $("#noteModal"), text = $("#noteText"), close = () => modal.classList.add("hidden");
  $("#noteTitle").textContent = !isNew ? "Edit note" : n.day ? `Note – ${dayName(n.day)}` : "Note for today";
  text.value = n.note || ""; $("#noteErr").classList.add("hidden"); $("#noteDelete").classList.toggle("hidden", isNew);
  $("#noteCancel").onclick = close;
  $("#noteDelete").onclick = () => { if (confirm("Delete this note?")) { close(); store.remove("events", n.id); } };
  $("#noteSave").onclick = async () => {
    const note = text.value.trim().slice(0, 500); if (!note) return $("#noteErr").classList.remove("hidden");
    close();
    if (!isNew) return note === n.note ? undefined : store.update("events", n.id, { note });
    const at = n.day ? new Date(n.day).setHours(12, 0, 0, Date.now() % 1000) : Date.now();   // any time on that day: it is never shown
    const ev = { type: "note", at, by, note }; if (store.user()) ev.byUid = store.user().uid;
    const id = await store.add("events", ev);
    toast("Note saved in the Diary", [["Undo", () => store.remove("events", id)]]);
  };
  modal.classList.remove("hidden"); text.focus();
}
$("#noteBtn").onclick = () => noteSheet({});
$("#dNoteAdd").onclick = () => noteSheet({ day: diaryDay });
function drawDiary() {
  const from = diaryDay ?? midnight(), isToday = diaryDay === null, end = shiftDay(from, 1), root = $("#diary");
  $("#dAdd").classList.toggle("hidden", isToday || !Array.isArray(diaryStop ? diaryOld : events));   // today's entries are added on Log
  const date = new Date(from).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  $("#dLabel").innerHTML = isToday ? `Today<small>${date}</small>` : from === shiftDay(midnight(), -1) ? `Yesterday<small>${date}</small>` : `${date}<small>Tap for today</small>`;
  $("#dNext").disabled = isToday; $("#dPrev").disabled = from <= dob();
  const rows = diaryStop ? diaryOld : events;
  renderNotes(rows, from, end);
  root.innerHTML = "";
  if (!Array.isArray(rows)) { root.innerHTML = `<div class="empty">${rows === "error" ? "Couldn't load this day. Check your signal and try again." : "Loading…"}</div>`; return; }
  const blocks = diaryBlocks({ events: rows, from, to: isToday ? Date.now() + 1 : end });
  if (!blocks.some((b) => b.items.length)) { root.innerHTML = `<div class="empty">${isToday ? "Nothing logged yet today" : "Nothing logged on this day"}</div>`; return; }
  if (!isToday) {   // the whole day at a glance, midnight to midnight; today's is on Log
    const c = countsIn(rows, from, end), where = (n, indoors) => (!n ? "None logged" : indoors ? `${indoors} indoors` : "All outside");
    root.innerHTML = `<div class="tiles daysum" role="group" aria-label="Whole day">${[["Wee", c.wee, where(c.wee, c.weeIn)], ["Poo", c.poo, where(c.poo, c.pooIn)],
      ["Sleep", duration(c.sleepMs), "In 24 hours"]].map(([l, big, sub]) => `<div class="tile"><div class="label">${l}</div><div class="big">${big}</div><div class="sub">${sub}</div></div>`).join("")}</div>`;
  }
  for (const b of blocks) {
    const c = b.counts, el = document.createElement(isToday ? "section" : "details"); el.className = "meal" + (b.meal ? "" : " early");   // today is always open; past days fold
    const inside = (n) => (n ? ` (${n} indoors)` : "");
    const line = [c.wee && `${c.wee} wee${inside(c.weeIn)}`, c.poo && `${c.poo} poo${inside(c.pooIn)}`, c.sleepMs >= MIN && `${duration(c.sleepMs)} asleep`,
      c.play && `${c.play} play`, c.walk && `${c.walk} walk${c.walk > 1 ? "s" : ""}`, c.treatGrams && `${c.treatGrams} g treats`].filter(Boolean).join(" · ");
    const tag = isToday ? "div" : "summary";
    el.innerHTML = `<${tag}><div class="mhead">${esc(b.title)}${b.meal ? `<span>${hm(b.meal.at)}${b.meal.grams ? ` · ${b.meal.grams} g` : ""}</span>` : ""}</div>
      <div class="mcount">${line || "Nothing else logged"}</div></${tag}>`;
    b.items.forEach((e) => el.append(eventRow(e)));
    if (diaryShow && b.items.some((e) => e.id === diaryShow)) { diaryOpen.add(b.id); diaryShow = null; }
    if (!isToday) { el.open = diaryOpen.has(b.id); el.ontoggle = () => (el.open ? diaryOpen.add(b.id) : diaryOpen.delete(b.id)); }
    root.append(el);
  }
}
const ADD_TYPES = ["wee", "poo", "out", "acc_wee", "acc_poo", "meal", "treat", "play", "walk", "sleep", "wake"];
$("#dAdd").onclick = () => {
  const day = diaryDay; if (day === null) return;
  $("#addTitle").textContent = `What was missed? ${dayName(day)}`;
  $("#addGrid").innerHTML = ADD_TYPES.map((t) => `<button type="button" data-t="${t}">${esc(LABEL[t])}</button>`).join("");
  $("#addGrid").onclick = (e) => { const t = e.target.closest("button")?.dataset.t; if (!t) return; $("#addModal").classList.add("hidden"); editEntry({ type: t, at: day }); };
  $("#addModal").classList.remove("hidden");
};
$("#addCancel").onclick = () => $("#addModal").classList.add("hidden");
$("#dPrev").onclick = () => showDiary(shiftDay(diaryDay ?? midnight(), -1));
$("#dNext").onclick = () => showDiary(shiftDay(diaryDay ?? midnight(), 1));
$("#dLabel").onclick = () => showDiary(midnight());

// =====================================================================
// Health: reminders, treatments, weight
// =====================================================================
const fmtDate = (d) => new Date(d + "T00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
const daysUntil = (ms) => Math.round((midnight(ms) - midnight()) / DAY);
const dueTag = (days) => days < 0 ? `<span class="tag over">${-days}d overdue</span>` : days === 0 ? `<span class="tag over">Today</span>`
  : days <= 7 ? `<span class="tag soon">in ${days}d</span>` : "";

function lastTreatment(kind) { return treatments.filter((t) => t.kind === kind).sort((a, b) => b.at - a.at)[0]; }
function nextTreatmentDue(kind) {
  const l = lastTreatment(kind); if (!l) return null;
  return l.at + (shared.intervals?.[kind] || defaults.intervals[kind]) * DAY;
}
async function logTreatment(kind, atMs, product) {
  const by = await who(`${TREAT[kind]} given – by who?`);
  if (by === null) return;
  await store.add("treatments", { kind, at: atMs, product: product || "", by });
  toast(`${TREAT[kind]} logged`);
}

// Cue dictionary (cues.js): owners add, edit, reorder and remove cues on the Train page; sitters read them in the guide.
// The toilet routine in the sitter guide stays fixed to the trainer's words (GUIDELINES.md); this list is the shared reference.
const saveCues = (list) => store.setDoc("settings", "main", { cues: normalise(list) });
const curCues = () => cuesOf(shared, shared.dogName || "Riley");
function renderCues() {
  const root = $("#cueList"); if (!root) return;
  const list = curCues(); root.innerHTML = "";
  if (!list.length) { root.innerHTML = `<div class="empty">No cues yet.</div>`; return; }
  list.forEach((c, i) => {
    const row = document.createElement("div"); row.className = "cuerow";
    row.innerHTML = `<div class="cw"><b>${esc(c.word)}</b><span>${esc(c.meaning)}</span></div><button class="btn ghost small">Edit</button>`;
    row.querySelector("button").onclick = () => editCue(i);
    root.append(row);
  });
}
function editCue(i) {   // i = -1 adds a new cue
  const modal = $("#cueModal"), err = $("#cueErr"), list = curCues(), isNew = i < 0, c = isNew ? { word: "", gesture: "", meaning: "", when: "" } : list[i];
  $("#cueTitle").textContent = isNew ? "Add a cue" : "Edit cue";
  $("#cueWord").value = c.word; $("#cueGesture").value = c.gesture; $("#cueMeaning").value = c.meaning; $("#cueWhen").value = c.when;
  $("#cueMoves").classList.toggle("hidden", isNew); $("#cueDelete").classList.toggle("hidden", isNew); err.classList.add("hidden");
  const close = () => modal.classList.add("hidden");
  $("#cueCancel").onclick = close;
  $("#cueSave").onclick = async () => {
    const next = { word: $("#cueWord").value, gesture: $("#cueGesture").value, meaning: $("#cueMeaning").value, when: $("#cueWhen").value };
    if (!next.word.trim()) { err.textContent = "Write the word or sound"; err.classList.remove("hidden"); return; }
    if (isNew && list.length >= 30) { err.textContent = "That's the most cues (30)"; err.classList.remove("hidden"); return; }
    close(); const out = list.slice(); if (isNew) out.push(next); else out[i] = next; await saveCues(out);
  };
  const shift = (dir) => async () => { close(); await saveCues(move(list, i, dir)); };
  $("#cueUp").onclick = shift(-1); $("#cueDown").onclick = shift(1);
  $("#cueDelete").onclick = async () => {
    close(); await saveCues(list.filter((_, k) => k !== i));
    toast(`“${c.word}” removed`, [["Undo", () => saveCues(list)]], 8000);
  };
  modal.classList.remove("hidden"); $("#cueWord").focus();
}
$("#cueAdd").onclick = () => editCue(-1);
$("#cueReset").onclick = async () => {
  if (!confirm("Replace your cues with the trainer's original four?")) return;
  const before = curCues(); await saveCues(defaultCues(shared.dogName || "Riley"));
  toast("Cues reset", [["Undo", () => saveCues(before)]], 8000);
};

// Poo diary (poo.js): every poo by day with its details, a 7-day pattern and gentle "ask your vet" flags. Tap an entry to edit it.
let pooAllDays = false;
function renderPooDiary() {
  const root = $("#pooDiary"); if (!root) return;
  const r = pooDiary(events, Date.now()), hh = (h) => `${String(h).padStart(2, "0")}:00`;
  const today = dayKey(Date.now()), yest = dayKey(Date.now() - DAY);
  const dayName = (d) => d.key === today ? "Today" : d.key === yest ? "Yesterday" : new Date(d.at).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  root.innerHTML = "";
  const line = document.createElement("p"); line.className = "pdline";
  line.textContent = r.total
    ? `Last 7 days: about ${r.perDay} a day${r.indoors ? ` (${r.indoors} indoors)` : ""}.${r.usual.length ? ` Usually around ${r.usual.map(hh).join(", ")}.` : ""} General guidance only; ask your vet if worried.`
    : "No poos logged in the last 7 days.";
  root.append(line);
  for (const f of r.flags) { const d = document.createElement("div"); d.className = "pdflag"; d.textContent = f.text; root.append(d); }
  for (const d of pooAllDays ? r.days : r.days.slice(0, 3)) {
    const h = document.createElement("div"); h.className = "pdday"; h.innerHTML = `<span>${esc(dayName(d))}</span><span>${d.entries.length ? d.entries.length + (d.entries.length === 1 ? " poo" : " poos") : "none logged"}</span>`;
    root.append(h);
    if (!d.entries.length) continue;
    const list = document.createElement("div"); list.className = "list";
    for (const e of d.entries) {
      const row = document.createElement("div"); row.className = "row";
      const detail = pooDetail(e);
      row.innerHTML = `<span class="t">${hm(e.at)}</span><button class="what">${e.type === "acc_poo" ? "Indoors" : "Outside"}<small>${detail ? esc(detail) : "Tap to add shape, colour or a note"}</small></button>${byline(e.by)}`;
      row.querySelector(".what").onclick = () => editEntry(e);
      list.append(row);
    }
    root.append(list);
  }
  if (r.days.length > 3) {
    const more = document.createElement("button"); more.className = "btn ghost small"; more.style.cssText = "width:100%;margin-top:10px";
    more.textContent = pooAllDays ? "Show fewer days" : `Show ${r.days.length - 3} earlier day${r.days.length > 4 ? "s" : ""}`;
    more.onclick = () => { pooAllDays = !pooAllDays; renderPooDiary(); };
    root.append(more);
  }
}
function renderUpcoming() {
  const items = [];
  for (const kind of ["worming", "flea"]) {
    const due = nextTreatmentDue(kind), l = lastTreatment(kind);
    if (due) items.push({ sort: due, title: TREAT[kind] + (l.product ? ` – ${l.product}` : ""), sub: fmtDay(due), days: daysUntil(due),
      action: ["Given", () => logTreatment(kind, Date.now(), l.product)] });
  }
  for (const h of health.filter((x) => !x.done)) {
    const t = new Date(h.due + "T00:00").getTime();
    items.push({ sort: t, title: h.kind + (h.title ? ` – ${h.title}` : ""), sub: fmtDate(h.due), days: daysUntil(t),
      action: ["Done", async () => { const by = await who("Marked done by?"); if (by !== null) store.update("health", h.id, { done: true, doneAt: Date.now(), doneBy: by }); }] });
  }
  items.sort((a, b) => a.sort - b.sort);
  const up = $("#upcoming"); up.innerHTML = "";
  if (!items.length) up.innerHTML = `<div class="empty">Nothing scheduled yet – log treatments and add jabs from your vet</div>`;
  for (const it of items) {
    const row = document.createElement("div"); row.className = "row";
    row.innerHTML = `<span class="what">${esc(it.title)}<small>${esc(it.sub)}</small></span>${dueTag(it.days)}<button class="done-btn">${it.action[0]}</button>`;
    row.querySelector(".done-btn").onclick = it.action[1];
    up.append(row);
  }
}

// How often to worm: presets, or a number of days. Saved as settings/main.intervals.worming (days), so due dates and reminders follow.
const WORM_EVERY = [[14, "2 weeks"], [28, "4 weeks"], [91, "3 months"]];
let wormCustom = false;   // "Custom" has just been picked, so show the box even if the days match a preset
function everyPicker(gap) {
  const custom = wormCustom || !WORM_EVERY.some(([d]) => d === +gap);
  return `<div class="every"><label for="wormEvery">Every</label><select id="wormEvery">${WORM_EVERY.map(([d, t]) => `<option value="${d}"${!custom && d === +gap ? " selected" : ""}>${t}</option>`).join("")}<option value="custom"${custom ? " selected" : ""}>Custom</option></select>
    ${custom ? `<input id="wormDays" type="number" inputmode="numeric" min="7" max="180" value="${esc(gap)}" aria-label="Days between worming doses"> days` : ""}</div>
    <p class="muted" style="font-size:14px;margin:6px 0 0">Ask your vet how often is right.</p>`;
}
function wireEvery(card, gap) {
  const save = async (d) => { await store.setDoc("settings", "main", { intervals: { worming: d } }); toast(`Worming every ${WORM_EVERY.find(([x]) => x === d)?.[1] || `${d} days`}`); };
  card.querySelector("#wormEvery").onchange = (e) => {
    wormCustom = e.target.value === "custom";
    if (wormCustom) { renderHealth(); $("#wormDays").focus(); } else save(+e.target.value);
  };
  const days = card.querySelector("#wormDays");
  if (days) days.onchange = () => { const d = Math.round(+days.value); if (d >= 7 && d <= 180) { wormCustom = false; save(d); } else { days.value = gap; toast("Choose 7 to 180 days"); } };
}
function renderHealth() {
  if (!store) return;
  renderUpcoming();
  // treatments card
  const tc = $("#treatments"); tc.innerHTML = "";
  for (const kind of ["worming", "flea"]) {
    const l = lastTreatment(kind), due = nextTreatmentDue(kind), gap = shared.intervals?.[kind] || defaults.intervals[kind];
    const card = document.createElement("div"); card.className = "card";
    const history = treatments.filter((t) => t.kind === kind).sort((a, b) => b.at - a.at).slice(0, 4);
    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
        <h3>${TREAT[kind]}</h3>${due ? dueTag(daysUntil(due)) || `<span class="tag ok">Next ${fmtDay(due)}</span>` : `<span class="tag soon">Not logged</span>`}
      </div>
      <div class="muted" style="font-size:14px">${l ? `Last: ${fmtDay(l.at)}${l.product ? " · " + esc(l.product) : ""} · ${esc(l.by || "")}` : "Ask the breeder when he was last treated, and log it here."}${kind === "flea" ? ` · every ${gap} days` : ""}</div>
      ${kind === "worming" ? everyPicker(gap) : ""}
      <div class="form"><div class="three">
        <input type="date" class="t-date" aria-label="Date given" value="${dayKey(Date.now())}">
        <input class="t-prod" placeholder="Product" value="${esc(l?.product || "")}">
        <button class="btn small t-log">Log</button>
      </div></div>
      <div class="hist">${history.map((t) => `<span>${fmtDay(t.at)}${t.product ? " · " + esc(t.product) : ""} ${t.by ? "· " + esc(t.by) : ""}</span>`).join("")}</div>`;
    if (kind === "worming") wireEvery(card, gap);
    card.querySelector(".t-log").onclick = () => {
      const d = card.querySelector(".t-date").value; if (!d) return;
      const at = d === dayKey(Date.now()) ? Date.now() : new Date(d + "T12:00").getTime();
      logTreatment(kind, at, card.querySelector(".t-prod").value.trim());
    };
    tc.append(card);
  }
  // done reminders
  const done = health.filter((h) => h.done).sort((a, b) => b.doneAt - a.doneAt).slice(0, 8);
  const dl = $("#doneList"); dl.innerHTML = done.length ? "" : `<div class="empty">Nothing yet</div>`;
  for (const h of done) {
    const row = document.createElement("div"); row.className = "row";
    row.innerHTML = `<span class="what">${esc(h.kind + (h.title ? ` – ${h.title}` : ""))}<small>${fmtDay(h.doneAt)}</small></span>${byline(h.doneBy)}<button class="x" aria-label="Undo">↺</button>`;
    row.querySelector(".x").onclick = () => store.update("health", h.id, { done: false });
    dl.append(row);
  }
}
$("#hDate").value = dayKey(Date.now());
$("#hAdd").onclick = async () => {
  const due = $("#hDate").value; if (!due) return;
  await store.add("health", { kind: $("#hKind").value, title: $("#hTitle").value.trim(), due, done: false, by: me, at: Date.now() });
  $("#hTitle").value = ""; toast("Reminder added");
};

function renderWeights() {
  const svg = $("#wChart"), pts = weights.slice(-20);
  if (!pts.length) { svg.innerHTML = ""; $("#wLatest").textContent = "No weights logged yet"; return; }
  const l = pts[pts.length - 1];
  $("#wLatest").innerHTML = `Latest <b>${l.kg} kg</b> · ${fmtDay(l.at)}${l.by ? " · " + esc(l.by) : ""}`;
  if (pts.length < 2) { svg.innerHTML = ""; return; }
  const ks = pts.map((p) => p.kg), lo = Math.min(...ks), hi = Math.max(...ks), span = hi - lo || 1;
  const t0 = pts[0].at, ts = (pts[pts.length - 1].at - t0) || 1;
  const xy = pts.map((p) => [8 + (284 * (p.at - t0)) / ts, 108 - (96 * (p.kg - lo)) / span]);
  svg.innerHTML = `<polyline fill="none" stroke="var(--accent)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" points="${xy.map((p) => p.join(",")).join(" ")}"/>` +
    xy.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.5" fill="var(--accent)"/>`).join("");
}
$("#wAdd").onclick = async () => {
  const kg = parseFloat($("#wKg").value); if (!(kg > 0 && kg < 120)) return;
  const by = await who("Weighed by?"); if (by === null) return;
  await store.add("weights", { kg, at: Date.now(), by }); $("#wKg").value = ""; toast("Weight logged");
};

// =====================================================================
// Training
// =====================================================================
function renderTrain() {
  if (!store) return;
  const sess = (skill) => training.filter((t) => t.skill === skill);
  renderTrainLog(sess("log"));
  renderSocial(sess("social"));
}
// Training log: free text, newest first, grouped by day. "Practised again" adds a reinforcement row ({of: entry id}).
let trainShowAll = false;
function renderTrainLog(rows) {
  const entries = rows.filter((r) => !r.of).sort((a, b) => b.at - a.at);
  const reinf = {};
  for (const r of rows) if (r.of) (reinf[r.of] ||= []).push(r);
  const root = $("#trainList"); root.innerHTML = "";
  if (!entries.length) { root.innerHTML = `<div class="card muted">Nothing logged yet. Write what you trained above.</div>`; return; }
  const today = dayKey(Date.now()), yest = dayKey(Date.now() - DAY);
  const dayName = (at) => { const k = dayKey(at); return k === today ? "Today" : k === yest ? "Yesterday" : new Date(at).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }); };
  let last = "";
  for (const e of trainShowAll ? entries : entries.slice(0, 30)) {
    const dn = dayName(e.at);
    if (dn !== last) { const h = document.createElement("div"); h.className = "tday"; h.textContent = dn; root.append(h); last = dn; }
    const rs = (reinf[e.id] || []).sort((a, b) => a.at - b.at), lastR = rs[rs.length - 1];
    const lastTxt = lastR ? (dayKey(lastR.at) === today ? `today ${hm(lastR.at)}` : dayKey(lastR.at) === yest ? "yesterday" : fmtDay(lastR.at)) : "";
    const row = document.createElement("div"); row.className = "trow";
    row.innerHTML = `<div class="twhat">${esc(e.what)}</div>
      <div class="tmeta">${hm(e.at)} · ${esc(e.by || "")}${rs.length ? ` · Practised ${rs.length}×, last ${esc(lastTxt)}` : ""}</div>
      <div class="tbtns"><button class="btn small">Practised again</button><button class="btn small ghost" aria-label="Edit this entry">Edit</button></div>`;
    const [again, edit] = row.querySelectorAll("button");
    again.onclick = () => trainAgain(e);
    edit.onclick = () => editTraining(e, rs);
    root.append(row);
  }
  if (!trainShowAll && entries.length > 30) {
    const more = document.createElement("button"); more.className = "btn ghost small"; more.style.width = "100%";
    more.textContent = `Show ${entries.length - 30} older`; more.onclick = () => { trainShowAll = true; renderTrainLog(rows); };
    root.append(more);
  }
}
async function trainAgain(e) {
  const r = await store.add("training", { skill: "log", what: e.what, of: e.id, at: Date.now(), by: me });
  const id = r?.id || r;
  toast("Practised again – logged", [["Undo", () => id && store.remove("training", id)]]);
}
$("#trainLog").onclick = async () => {
  const what = $("#trainWhat").value.trim().slice(0, 300); if (!what) { $("#trainWhat").focus(); return; }
  await store.add("training", { skill: "log", what, at: Date.now(), by: me });
  $("#trainWhat").value = ""; toast("Training logged");
};
function editTraining(e, rs) {
  const modal = $("#trainModal"), err = $("#trainEditErr");
  $("#trainEditWhat").value = e.what; $("#trainEditTime").value = hm(e.at); err.classList.add("hidden");
  const close = () => modal.classList.add("hidden");
  $("#trainEditCancel").onclick = close;
  $("#trainEditSave").onclick = async () => {
    const what = $("#trainEditWhat").value.trim().slice(0, 300), m = /^(\d{1,2}):(\d{2})$/.exec($("#trainEditTime").value);
    const fail = (t) => { err.textContent = t; err.classList.remove("hidden"); };
    if (!what) return fail("Write what was trained");
    if (!m) return fail("Pick a time");
    const d = new Date(e.at); d.setHours(+m[1], +m[2], 0, 0);
    if (d.getTime() > Date.now()) return fail("That time hasn't happened yet");
    const patch = {}; if (what !== e.what) patch.what = what; if (d.getTime() !== e.at) patch.at = d.getTime();
    close();
    if (Object.keys(patch).length) await store.update("training", e.id, patch);
  };
  $("#trainEditDelete").onclick = async () => {
    close();
    const { id, ...rest } = e;
    await Promise.all([store.remove("training", e.id), ...rs.map((r) => store.remove("training", r.id))]);
    toast("Training entry deleted", [["Undo", async () => {
      const n = await store.add("training", rest), nid = n?.id || n;
      for (const r of rs) { const { id: _i, ...rr } = r; await store.add("training", { ...rr, of: nid }); }
    }]], 8000);
  };
  modal.classList.remove("hidden"); $("#trainEditWhat").focus();
}
// Socialisation checklist. One tap ticks an item (logged as happy); repeatable items count up. Both owners share it.
const socialOpen = new Set();   // every group starts closed: the counts are the summary
function renderSocial(social) {
  const by = {};
  for (const s of social) (by[socialName(s.item)] ||= []).push(s);
  const root = $("#socialGroups"); root.innerHTML = "";
  for (const grp of SOCIAL_GROUPS) {
    const done = grp.items.filter((i) => by[i.label]).length;
    const d = document.createElement("details"); d.className = "sgroup"; d.open = socialOpen.has(grp.id);
    d.ontoggle = () => { d.open ? socialOpen.add(grp.id) : socialOpen.delete(grp.id); };
    d.innerHTML = `<summary><span>${esc(grp.title)}</span><b>${done} of ${grp.items.length}</b></summary>`;
    const list = document.createElement("div"); list.className = "slist";
    for (const it of grp.items) {
      const rows = by[it.label] || [], n = rows.length, unsure = n && rows[rows.length - 1].reaction === "unsure";
      const row = document.createElement("div"); row.className = "chkrow";
      const main = document.createElement("button");
      main.className = "stick" + (n ? (unsure ? " unsure" : " seen") : "");
      main.setAttribute("role", "checkbox"); main.setAttribute("aria-checked", n ? "true" : "false");
      main.innerHTML = `<i aria-hidden="true">${n ? (unsure ? "?" : "✓") : ""}</i><span>${esc(it.label)}</span>` +
        (n > 1 ? `<b>${n}×</b>` : "") + (unsure ? `<em>go slower</em>` : "");
      main.onclick = () => (n && it.once ? socialUntick(it.label, rows) : socialTick(it.label, rows));
      row.append(main);
      if (n && !it.once) {
        const less = document.createElement("button"); less.className = "sminus"; less.textContent = "−";
        less.setAttribute("aria-label", `Remove the last ${it.label} entry`);
        less.onclick = () => socialUntick(it.label, rows); row.append(less);
      }
      list.append(row);
    }
    d.append(list); root.append(d);
  }
}
async function socialTick(item, rows) {
  const e = await store.add("training", { skill: "social", item, reaction: "happy", at: Date.now(), by: me });
  const id = e?.id || e;
  toast(`😊 ${item} – ticked${rows.length ? ` (${rows.length + 1}×)` : ""}`, [
    ["Unsure", async () => { if (id) { await store.update("training", id, { reaction: "unsure" }); toast("Go slower next time: more distance, add food", [], 7000); } }],
    ["Undo", () => id && store.remove("training", id)],
  ], 6000);
}
async function socialUntick(item, rows) {
  const last = rows[rows.length - 1]; if (!last) return;
  await store.remove("training", last.id);
  const { id, ...rest } = last;
  toast(`${item} – removed`, [["Undo", () => store.add("training", rest)]]);
}

// =====================================================================
// Photos
// =====================================================================
function renderPhotos() {
  if (!store) return;
  const grid = $("#photoGrid"); grid.innerHTML = "";
  const list = [...photos].reverse();
  if (!list.length) grid.innerHTML = `<div class="empty" style="grid-column:1/-1">No photos yet – one a day makes a lovely growth timelapse.</div>`;
  list.forEach((p) => {
    const b = document.createElement("button");
    b.innerHTML = `<img alt="" loading="lazy"><span>${photoLabel(p)}</span>`;
    b.querySelector("img").src = p.thumb;
    b.onclick = () => openViewer(photos.indexOf(p));
    grid.append(b);
  });
  $("#photoTools").classList.toggle("hidden", photos.length < 2);
  $("#takePhoto").textContent = photos.some((p) => p.day === dayKey(Date.now())) ? "Retake today's photo" : "Take today's photo";
}
function weightNear(ms) {
  let best = null;
  for (const w of weights) if (Math.abs(w.at - ms) <= 3 * DAY && (!best || Math.abs(w.at - ms) < Math.abs(best.at - ms))) best = w;
  return best;
}
function photoLabel(p) {
  const at = new Date(p.day + "T12:00").getTime(), w = weightNear(at);
  return `Wk ${weekAt(at)} · ${fmtDay(at)}${w ? ` · ${w.kg} kg` : ""}`;
}
$("#takePhoto").onclick = () => $("#photoInput").click();
$("#photoNudge").onclick = () => { showTab("photos"); $("#photoInput").click(); };
// Saves one photo as the photo for `day` (YYYY-MM-DD). `takenAt` is when it was taken, if known.
async function savePhoto(file, day, takenAt = Date.now()) {
  toast("Saving photo…", [], 15000);
  try {
    const { full, thumb, w, h } = await compressPhoto(file);
    await store.setDoc("photoFull", day, { day, full });
    await store.setDoc("photos", day, { day, thumb, w, h, at: takenAt, by: me });
    fullCache.delete(day);
    toast(day === dayKey(Date.now()) ? "Today's photo saved" : `Photo saved for ${fmtDay(new Date(day + "T12:00").getTime())}`);
  } catch (err) { toast("Couldn't save photo: " + err.message, [], 8000); }
}
// Camera: one tap, and it is today's photo.
$("#photoInput").onchange = async (e) => {
  const file = e.target.files?.[0]; e.target.value = "";
  if (!file) return;
  const day = dayKey(Date.now());
  if (photos.some((p) => p.day === day) && !confirm("Replace today's photo?")) return;
  await savePhoto(file, day);
};
// Gallery: the day comes from the photo's own date (EXIF, else the file's date) and can be changed before saving.
async function pickedPhoto(e) {
  const file = e.target.files?.[0]; e.target.value = "";
  if (!file) return;
  try {
    let taken = null;
    try { taken = exifTakenAt(await file.slice(0, 256 * 1024).arrayBuffer()); } catch {}
    if (!taken && file.lastModified) taken = file.lastModified;
    const now = Date.now(), usable = taken && taken <= now && taken >= dob() - DAY;
    const modal = $("#photoModal"), input = $("#photoDay"), note = $("#photoDayNote"), url = URL.createObjectURL(file);
    $("#photoPrev").src = url;
    input.min = dayKey(dob()); input.max = dayKey(now); input.value = dayKey(usable ? taken : now);
    const upd = () => {
      const d = input.value, has = photos.some((p) => p.day === d);
      note.textContent = !d ? "" : has ? "This day already has a photo. Saving replaces it." : usable && d === dayKey(taken) ? "Day taken from the photo's own date." : "";
      $("#photoSave").disabled = !d;
    };
    input.oninput = upd; upd();
    const close = () => { modal.classList.add("hidden"); URL.revokeObjectURL(url); };
    $("#photoCancel").onclick = close;
    $("#photoSave").onclick = async () => { const d = input.value; if (!d) return; close(); await savePhoto(file, d, d === dayKey(taken) ? taken : new Date(d + "T12:00").getTime()); };
    modal.classList.remove("hidden");
  } catch (err) { toast("Couldn't open that photo: " + (err.message || err), [], 8000); }
}
$("#photoFile").onchange = pickedPhoto;
$("#photoUpload").onchange = pickedPhoto;

// ---- Display mode (console, view-only): a slow photo carousel next to the status ----
const isDisplay = () => document.body.classList.contains("display");
let cIdx = 0, cTimer = null, cFront = 0, cDay = "";
function syncDisplay() {
  const on = isDisplay(), btn = $("#displayToggle");
  btn.querySelector("span").textContent = on ? "Log" : "Display";
  btn.querySelector("use").setAttribute("href", on ? "#i-plus" : "#i-photo");
  btn.setAttribute("aria-label", on ? "Back to logging" : "Switch to display view");
  clearInterval(cTimer); cTimer = null;
  if (on) { cIdx = 0; slide(); cTimer = setInterval(() => { cIdx++; slide(); }, 12000); }
}
// Fill whatever height is left under the tiles, so the page never scrolls.
function fitCarousel() {
  const box = $("#carousel"); if (!isDisplay()) return;
  box.style.height = Math.max(180, innerHeight - box.getBoundingClientRect().top - 14) + "px";
}
addEventListener("resize", () => isDisplay() && fitCarousel());
async function slide() {
  fitCarousel();
  const box = $("#carousel"), list = [...photos].reverse();   // newest first, then back through the weeks
  box.classList.toggle("none", !list.length);
  if (!list.length) return;
  const p = list[cIdx % list.length]; cDay = p.day;
  const imgs = box.querySelectorAll(".slide"), next = imgs[1 - cFront], cur = imgs[cFront];
  next.src = p.thumb; next.classList.add("on"); cur.classList.remove("on"); cFront = 1 - cFront;
  $("#carCap").textContent = photoLabel(p);
  try { const full = await fullOf(p); if (cDay === p.day && full && next.src !== full) next.src = full; } catch {}
}

let vIndex = 0, vCompare = false, lapseTimer = null;
const fullCache = new Map();
async function fullOf(p) {
  if (fullCache.has(p.day)) return fullCache.get(p.day);
  const d = await store.get("photoFull", p.day);
  const src = d?.full || p.thumb; fullCache.set(p.day, src); return src;
}
function figure(p, tag) {
  const f = document.createElement("figure");
  f.innerHTML = `<img alt=""><figcaption>${tag ? tag + " · " : ""}${photoLabel(p)}</figcaption>`;
  const img = f.querySelector("img"); img.src = p.thumb;
  fullOf(p).then((src) => { img.src = src; });
  return f;
}
function showViewerFrame() {
  const p = photos[vIndex]; if (!p) return;
  const box = $("#vImgs"); box.innerHTML = ""; box.classList.toggle("compare", vCompare);
  if (vCompare && photos[0] && vIndex !== 0) box.append(figure(photos[0], "First"));
  box.append(figure(p, vCompare ? "This" : ""));
  $("#vTitle").textContent = `${vIndex + 1} of ${photos.length}${p.by ? " · by " + p.by : ""}`;
  $("#vPrev").disabled = vIndex === 0; $("#vNext").disabled = vIndex === photos.length - 1;
  $("#vCompare").textContent = vCompare ? "Single view" : "Compare with first";
}
function openViewer(i, compare = false) { stopLapse(); vIndex = i; vCompare = compare; $("#viewer").classList.remove("hidden"); showViewerFrame(); }
function stopLapse() { clearInterval(lapseTimer); lapseTimer = null; }
$("#vClose").onclick = () => { stopLapse(); $("#viewer").classList.add("hidden"); };
$("#vPrev").onclick = () => { stopLapse(); if (vIndex > 0) { vIndex--; showViewerFrame(); } };
$("#vNext").onclick = () => { stopLapse(); if (vIndex < photos.length - 1) { vIndex++; showViewerFrame(); } };
$("#vCompare").onclick = () => { stopLapse(); vCompare = !vCompare; showViewerFrame(); };
$("#compareFirst").onclick = () => openViewer(photos.length - 1, true);
$("#playLapse").onclick = () => {
  openViewer(0);
  const box = $("#vImgs");
  lapseTimer = setInterval(() => {
    if (vIndex >= photos.length - 1) return stopLapse();
    vIndex++;
    const p = photos[vIndex];  // thumbs only for a smooth timelapse
    box.innerHTML = `<figure><img alt="" src="${p.thumb}"><figcaption>${photoLabel(p)}</figcaption></figure>`;
    $("#vTitle").textContent = `${vIndex + 1} of ${photos.length}`;
  }, 350);
};


// =====================================================================
// Sitter guide (read-only; every figure comes from settings and GUIDELINES.md)
// =====================================================================
const phoneHref = (p) => "tel:" + String(p || "").replace(/[^\d+]/g, "");
function renderGuide() {
  const body = $("#guideBody"); if (!body || $("#guide").classList.contains("hidden")) return;
  const name = esc(shared.dogName || "Riley"), n = Math.max(1, +shared.mealsPerDay || 4), per = portion();
  const interval = shared.weeIntervalMin || 60, bed = esc(shared.bedtime || "22:00");
  const mins = (ms) => Math.round(ms / MIN);
  const card = (title, inner) => inner ? `<div class="card"><h3>${title}</h3>${inner}</div>` : "";
  const contact = (label, who, phone, addr) => (who || phone || addr) ? `<div class="contact"><div><b>${esc(label)}</b>${who ? `<br>${esc(who)}` : ""}${addr ? `<br><span class="muted">${esc(addr)}</span>` : ""}</div>${phone ? `<a class="call" href="${esc(phoneHref(phone))}">📞 ${esc(phone)}</a>` : ""}</div>` : "";

  const meals = `<p class="big">${n} meal${n === 1 ? "" : "s"} a day${per ? ` · ${per} g each` : ""}</p>
    ${per ? `<p class="muted">${esc(shared.dailyGrams)} g in total for the day${fp().treatBudget ? `, of which ${fp().treatBudget} g is for treats` : ""}.</p>` : `<p class="muted">Portion not set yet – follow the feeding guide on the bag.</p>`}
    ${shared.foodBrand ? `<p>Food: <b>${esc(shared.foodBrand)}</b></p>` : ""}
    ${shared.mealTimes ? `<p>Meal times: <b>${esc(shared.mealTimes)}</b></p>` : ""}`;

  const toilet = `<p class="big">Out every ${interval} min while awake</p>
    <p>Also take ${name} out:</p>
    <ul>
      <li>straight after waking up</li>
      <li>${mins(AFTER_MEAL)} min after a meal</li>
      <li>${mins(AFTER_PLAY)} min after play or training</li>
      <li>${mins(AFTER_PLAY)} min after visitors arrive or any excitement</li>
      <li>last thing at night – from 30 min before bedtime (${bed})</li>
      <li>straight after an accident, to finish outside</li>
      <li>${mins(RETRY_AFTER_NOTHING)} min after a trip where nothing happened</li>
    </ul>
    <p><b>Signs he needs to go:</b> panting, intense sniffing at the floor, circling, or looking at you and then at the door.</p>`;

  const routine = `<ol>
      <li>Say <b>“Outside”</b>, then go to his toilet spot. Keep it calm and boring.</li>
      <li>At the spot, say <b>“Busy busy”</b>, then ignore him until he has gone.</li>
      <li>As he finishes, say <b>“Good”</b> and give a treat. Play comes <i>after</i> he has gone.</li>
      <li>Nothing in 5 minutes? Go back inside, supervise closely and try again in 10–15 minutes.</li>
    </ol>`;

  const accidents = `<p>An accident is just an accident. Please don’t tell ${name} off or raise your voice – he’ll only learn to go in hidden places.</p>
    <ul><li>If you catch him in the act, calmly say “Outside” and take him to his spot. Reward him if he finishes there.</li>
      <li>Clean up while he’s busy with something else, using an <b>enzymatic cleaner</b> (or biological laundry liquid and water). No bleach or ammonia – they leave a toilet smell.</li></ul>`;

  const night = `<p>Bedtime is around <b>${bed}</b>. Take ${name} out last thing, then settle him.</p>
    <ul><li>Only crate him when he’s tired and satisfied, after play.</li>
      <li>Load a Lickimat, Kong or snuffle mat first.</li>
      <li>If he’s fallen asleep elsewhere, move him to his bed.</li>
      <li>If he whines, ignore it and let him out when he’s quiet.</li></ul>
    ${shared.crateNotes ? `<p class="notes">${esc(shared.crateNotes)}</p>` : ""}`;

  const m = members(), ph = shared.ownerPhones || [];
  const contacts = [
    contact("Vet", shared.vetName, shared.vetPhone, shared.vetAddress),
    contact("Emergency vet", shared.emergencyVetName, shared.emergencyVetPhone, ""),
    ...m.map((who, i) => contact("Owner", who, ph[i], "")),
  ].join("");

  const cues = cuesOf(shared, shared.dogName || "Riley");
  const cuesHtml = cues.map((c) => `<p class="cueg"><b>“${esc(c.word)}”</b>${c.gesture ? ` <span class="g">· gesture: ${esc(c.gesture)}</span>` : ""}<br>${esc(c.meaning)}${c.when ? `<br><span class="muted">${esc(c.when)}</span>` : ""}</p>`).join("");
  body.innerHTML = `<h1>${name}’s guide</h1><p class="sub">${esc(ageText())}</p>
    ${card("Food", meals)}
    ${card("Toilet trips", toilet)}
    ${card("The toilet routine", routine)}
    ${card("Cues – the words we use", cuesHtml)}
    ${card("Accidents", accidents)}
    ${card("Bedtime and crate", night)}
    ${shared.microchip ? card("Microchip", `<p class="big">${esc(shared.microchip)}</p>`) : ""}
    ${card("Who to call", contacts || `<p class="muted">Add the vet on the Profile page, and the owners’ phone numbers in Settings → Sitter guide details.</p>`)}
    ${shared.quirks ? card("Quirks &amp; notes", `<p class="notes">${esc(shared.quirks)}</p>`) : ""}`;
}
$("#openGuide").onclick = () => { showTab("guide"); renderGuide(); };
$("#guideBack").onclick = () => showTab(role === "sitter" ? "log" : "settings");
$("#guidePrint").onclick = () => print();

// =====================================================================
// Profile: the key numbers at a glance (owners only). Opened from the photo or name in the header.
// Vet, emergency vet and microchip live in settings/main because the sitter guide shows them. Insurance, the vet plan
// and the online vet login live in profile/main, which sitters cannot read (firestore.rules).
// =====================================================================
let priv = {}, profErr = false, profEditing = false, profShow = false;   // profShow: the password is readable (never on opening)
const PROFILE = [
  ["Vet", [["vetName", "Vet"], ["vetPhone", "Phone", "tel"], ["vetAddress", "Address"]]],
  ["Emergency vet", [["emergencyVetName", "Name and address"], ["emergencyVetPhone", "Phone", "tel"]]],
  ["Online emergency vet", [["onlineVetSite", "Website", "web", 1], ["onlineVetEmail", "Login email", "copy", 1], ["onlineVetPassword", "Password", "secret", 1]]],
  ["Vet plan", [["vetPlan", "Plan", "", 1], ["vetPlanNumber", "Plan number", "copy", 1]]],
  ["Insurance", [["insurer", "Insurer", "", 1], ["policyNumber", "Policy number", "copy", 1], ["claimsPhone", "Claims phone", "tel", 1]]],
  ["Microchip", [["microchip", "Number", "copy"]]],
];   // [setting, label, what the button does, 1 = owner-only]
// Only ever a web address: "vet.example" gets https://, and anything that isn't http(s) gets no link.
const webHref = (v) => { try { const u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`); return u.hostname.includes(".") ? u.href : ""; } catch { return ""; } };
function renderProfile() {
  const root = $("#profBody"); if (!root || role === "sitter" || profEditing || $("#profile").classList.contains("hidden")) return;
  $("#profEdit").textContent = "Edit"; $("#profDone").textContent = "‹ Done";
  const w = weights[weights.length - 1], line = (label, v, btn = "") => `<div class="pline"><div class="pv"><small>${esc(label)}</small>${v ? esc(v) : `<span class="none">Not added</span>`}</div>${btn}</div>`;
  root.innerHTML = `<div class="card"><h3>${esc(shared.dogName || "Riley")}</h3>
      ${line("Latest weight", w ? `${w.kg} kg` : "", `<button class="btn ghost" id="profWeigh">Log</button>`)}
      ${line("Weighed", w ? fmtDate(dayKey(w.at)) : "")}
      ${line("Born", shared.birthDate ? `${new Date(shared.birthDate + "T00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })} · ${ageText(false)}` : "")}</div>
      <button class="btn ghost" id="profShare" style="width:100%;min-height:48px;margin-bottom:12px">Share with Claude</button>`
    + PROFILE.map(([title, fields]) => `<div class="card"><h3>${title}</h3>${fields.map(([k, label, kind, own]) => {
      const v = String((own ? priv : shared)[k] || "");
      const copy = `<button class="btn ghost" data-copy="${k}">Copy</button>`;
      if (v && kind === "secret") return line(label, profShow ? v : "••••••••", `<button class="btn ghost" id="profReveal" aria-pressed="${profShow}">${profShow ? "Hide" : "Show"}</button>${copy}`);
      if (v && kind === "web") return line(label, v, webHref(v) ? `<a class="btn ghost" href="${esc(webHref(v))}" target="_blank" rel="noopener noreferrer">Open</a>` : "");
      return line(label, v, v && kind === "tel" ? `<a class="btn ghost" href="${esc(phoneHref(v))}">Call</a>` : v && kind === "copy" ? copy : "");
    }).join("")}</div>`).join("")
    + (profErr ? `<p class="muted">Couldn’t load insurance, vet plan and online vet login. The updated Firestore rules may not be published yet.</p>` : "");
  root.querySelectorAll("[data-copy]").forEach((b) => (b.onclick = async () => {
    const k = b.dataset.copy, v = String((k in priv ? priv : shared)[k] || "");
    try { await navigator.clipboard.writeText(v); toast("Copied"); } catch { toast(k === "onlineVetPassword" ? "Couldn’t copy. Tap Show to read it" : v); }
  }));
  const reveal = $("#profReveal"); if (reveal) reveal.onclick = () => { profShow = !profShow; renderProfile(); };
  $("#profShare").onclick = openShare;
  $("#profWeigh").onclick = () => { const d = $("#wKg").closest("details"); if (isConsole()) return toast("Log weight on a phone, under Health"); showTab("health"); d.open = true; $("#wKg").focus(); };
}
// Share with Claude (share.js): show the summary first, then hand it to the phone's share menu, or copy it.
// The sheet listens for the days older than the live window only while it is open.
let shareStop = null;
function openShare() {
  if (role === "sitter") return;
  const box = $("#shareText"), go = $("#shareGo"), copy = $("#shareCopy"), first = shareFrom(Date.now()) - DAY;   // a day earlier, for a sleep that crossed midnight
  let old = null;
  const ready = (on) => { go.disabled = copy.disabled = !on; };
  const build = () => {
    const hide = members().flatMap((m, i) => [[m, `Owner ${i + 1}`], [m.split(" ")[0], `Owner ${i + 1}`]]);
    for (const i of invites) hide.push([i.name, "the sitter"]);
    for (const [title, fields] of PROFILE) for (const [k, , , own] of fields) hide.push([String((own ? priv : shared)[k] || ""), `[${title.toLowerCase()} removed]`]);
    for (const ph of shared.ownerPhones || []) hide.push([String(ph || ""), "[number removed]"]);
    const treat = (kind) => { const l = lastTreatment(kind); return { label: TREAT[kind], last: l?.at, product: l?.product, due: nextTreatmentDue(kind), every: shared.intervals?.[kind] || defaults.intervals[kind] }; };
    box.value = claudeSummary({ now: Date.now(), name: shared.dogName || "Riley", dob: dob(), arrival: arrival(), size: shared.adultSize, weights,
      mealsPerDay: +shared.mealsPerDay || 4, dailyGrams: +shared.dailyGrams || 0, treatGrams: treatGramsOf(shared), foodBrand: shared.foodBrand,
      wakeTime: shared.wakeTime || "06:30", bedtime: shared.bedtime || "22:00", weeIntervalMin: +shared.weeIntervalMin || 60, cues: curCues(),
      treatments: ["worming", "flea"].map(treat), health, training: training.map((x) => (x.skill === "social" ? { ...x, label: socialName(x.item) } : x)),
      events: [...(old || []), ...events], labels: LABEL, detail: pooDetail, missing: !old, hide });
    ready(true);
  };
  box.value = "Loading…"; ready(false);
  $("#shareSheet").classList.remove("hidden");
  go.classList.toggle("hidden", !navigator.share);
  shareStop?.(); shareStop = store.subscribe("events", (rows) => { old = rows; build(); }, first, liveSince);
  copy.onclick = async () => { try { await navigator.clipboard.writeText(box.value); toast("Copied. Paste it into Claude"); } catch { box.focus(); box.select(); toast("Select the text and copy it"); } };
  go.onclick = async () => { try { await navigator.share({ title: `${shared.dogName || "Riley"}'s puppy log`, text: box.value }); } catch (e) { if (e.name !== "AbortError") copy.onclick(); } };
}
$("#shareDone").onclick = () => { shareStop?.(); shareStop = null; $("#shareSheet").classList.add("hidden"); };
function editProfile() {
  profEditing = true; $("#profEdit").textContent = "Save"; $("#profDone").textContent = "Cancel";
  $("#profBody").innerHTML = PROFILE.map(([title, fields]) => `<div class="card"><h3>${title}</h3>${fields.map(([k, label, kind, own]) =>
    `<div class="field"><label for="p_${k}">${esc(label)}</label><input id="p_${k}" maxlength="200" autocomplete="off"${kind === "tel" ? ` type="tel" inputmode="tel"` : kind === "web" ? ` inputmode="url" autocapitalize="none" spellcheck="false"` : k.startsWith("onlineVet") ? ` autocapitalize="none" autocorrect="off" spellcheck="false"${kind === "secret" ? "" : ` inputmode="email"`}` : ""} value="${esc(String((own ? priv : shared)[k] || ""))}"></div>`).join("")}</div>`).join("");
  scrollTo(0, 0);
}
async function saveProfile() {
  const open = {}, own = {};
  for (const [, fields] of PROFILE) for (const [k, , , o] of fields) {
    const v = $("#p_" + k).value.trim(), was = String((o ? priv : shared)[k] || "");
    if (v !== was) (o ? own : open)[k] = v;
  }
  try {
    if (Object.keys(open).length) await store.setDoc("settings", "main", open);
    if (Object.keys(own).length) await store.setDoc("profile", "main", own);
  } catch (e) {
    console.error(e);   // stay in the form, so nothing typed is lost
    return toast(e.code === "permission-denied" ? "Insurance, vet plan and online vet login not saved: publish the updated Firestore rules first" : "Couldn’t save. Try again", [], 8000);
  }
  Object.assign(shared, open); Object.assign(priv, own);
  profEditing = false; renderProfile(); toast("Saved");
}
$("#profileBtn").onclick = () => showTab("profile");
$("#profDone").onclick = () => { if (profEditing) { profEditing = false; renderProfile(); } else showTab("log"); };
$("#profEdit").onclick = () => (profEditing ? saveProfile() : editProfile());

// =====================================================================
// Settings
// =====================================================================
function fillSettings() {
  const m = members();
  const sel = $("#sMe");
  sel.innerHTML = [...new Set([...m, me].filter(Boolean))].map((n) => `<option>${esc(n)}</option>`).join("");
  sel.value = me;
  $("#sM1").value = m[0] || ""; $("#sM2").value = m[1] || "";
  $("#sCode").textContent = household; $("#sView").value = ls.get("riley:view", "auto");
  $("#sDog").value = shared.dogName; $("#sDob").value = shared.birthDate; $("#sArr").value = shared.arrivalDate || "";
  $("#sSize").value = shared.adultSize || "medium";
  $("#sMeals").value = shared.mealsPerDay; $("#sGrams").value = shared.dailyGrams || "";
  $("#sInt").value = shared.weeIntervalMin; $("#sBed").value = shared.bedtime || "22:00"; $("#sWake").value = shared.wakeTime || "06:30"; $("#sWalks").value = shared.walksFrom || "";
  $("#sFlea").value = shared.intervals.flea;
  const ph = shared.ownerPhones || [];
  $("#sFood").value = shared.foodBrand || ""; $("#sMealTimes").value = shared.mealTimes || "";
 
  $("#sPh1").value = ph[0] || ""; $("#sPh2").value = ph[1] || "";
  $("#sPh1L").textContent = `${m[0] || "Person 1"} – phone`; $("#sPh2L").textContent = `${m[1] || "Person 2"} – phone`;
  $("#sCrate").value = shared.crateNotes || ""; $("#sQuirks").value = shared.quirks || "";
}
$("#sSave").onclick = async () => {
  const clamp = (v, lo, hi, d) => Math.min(hi, Math.max(lo, Math.round(+v) || d));
  const m1 = $("#sM1").value.trim(), m2 = $("#sM2").value.trim();
  const newMembers = [m1, m2].filter(Boolean);
  me = $("#sMe").value || me;
  if (!newMembers.includes(me) && newMembers.length) me = newMembers[0];
  ls.set("riley:me", me);
  ls.set("riley:view", $("#sView").value);
  const grams = clamp($("#sGrams").value, 0, 2000, 0);
  const patch = {
    members: newMembers, dogName: $("#sDog").value.trim() || "Riley", birthDate: $("#sDob").value, arrivalDate: $("#sArr").value,
    adultSize: $("#sSize").value, mealsPerDay: clamp($("#sMeals").value, 1, 6, 4), dailyGrams: grams,
    weeIntervalMin: clamp($("#sInt").value, 15, 480, 60), bedtime: $("#sBed").value || "22:00", wakeTime: $("#sWake").value || "06:30", walksFrom: $("#sWalks").value || "",
    intervals: { flea: clamp($("#sFlea").value, 7, 180, 30) },
    foodBrand: $("#sFood").value.trim(), mealTimes: $("#sMealTimes").value.trim(),
    ownerPhones: [$("#sPh1").value.trim(), $("#sPh2").value.trim()],
    crateNotes: $("#sCrate").value.trim(), quirks: $("#sQuirks").value.trim(),
  };
  if (grams !== (+shared.dailyGrams || 0)) { patch.gramsSetWeight = weights.length ? weights[weights.length - 1].kg : null; patch.gramsSetAt = Date.now(); }
  await store.setDoc("settings", "main", patch);
  if (store.user()) {  // owners list: you plus (optionally) your partner
    const mine = (store.user().email || "").toLowerCase(), partner = $("#sOwn2").value.trim().toLowerCase();
    const emails = [mine, ...(partner && partner !== mine ? [partner] : [])];
    if (partner && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(partner)) { toast("That partner email doesn't look right"); return; }
    if (emails.join() !== ownerEmails.join()) { await store.setDoc("meta", "owners", { emails }); ownerEmails = emails; }
  }
  toast("Saved"); applyView();
  if (isConsole()) showTab("log");   // close the overlay
};
$("#shareLink").onclick = async () => {
  const url = `${location.origin}${location.pathname}?h=${encodeURIComponent(household)}`;
  try { if (navigator.share) await navigator.share({ title: `Join ${shared.dogName}'s app`, url }); else { await navigator.clipboard.writeText(url); toast("Link copied"); } }
  catch {}
};
$("#leave").onclick = () => { if (confirm("Leave this household on this device? The data stays for everyone else.")) { ls.del("riley:hh"); location.reload(); } };
// Tap the clock on the console to get back to phone view (for settings)
$("#clock").onclick = () => showTab("settings");

// =====================================================================
// Opening instantly, and updates (issue #10). sw.js keeps the app's files on the device; a new version waits until it's asked for.
// =====================================================================
async function keepOnDevice() {
  if (!("serviceWorker" in navigator)) return;
  if (["localhost", "127.0.0.1"].includes(location.hostname) && !ls.get("riley:sw")) return;   // while developing, always use the files on disk
  const sw = navigator.serviceWorker, bar = $("#updateBar");
  const kept = (await caches.keys()).some((k) => k.startsWith("riley-shell-"));   // not yet: the worker in charge only shows reminders
  let had = !!sw.controller && kept, asked = false;
  const apply = (worker) => { asked = true; worker.postMessage("update"); };
  const offer = (worker) => { bar.classList.remove("hidden"); bar.onclick = () => (worker.state === "installed" ? apply(worker) : location.reload()); };
  sw.addEventListener("controllerchange", () => {
    if (asked) return location.reload();
    if (had) { bar.classList.remove("hidden"); bar.onclick = () => location.reload(); }   // updated from another tab
    had = true;
  });
  const opened = Date.now(), reg = await sw.register("sw.js", { updateViaCache: "none" });
  if (reg.waiting && had) {   // downloaded last time: just opened, so nothing is in progress and it can be used now
    if (Date.now() - opened < 1500 && !document.querySelector(".modal:not(.hidden)")) return apply(reg.waiting);
    offer(reg.waiting);
  }
  reg.addEventListener("updatefound", () => {
    const w = reg.installing;
    w?.addEventListener("statechange", () => { if (w.state === "installed" && had) offer(w); });
  });
  const check = () => reg.update().catch(() => {});   // no signal: try again later
  document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
  setInterval(check, 30 * MIN);   // the wall iPad is never closed
}

// =====================================================================
// Boot (last, so everything above is defined)
// =====================================================================
keepOnDevice().catch(console.error);
if (household && (me || inviteId())) start(); else showSetup();
