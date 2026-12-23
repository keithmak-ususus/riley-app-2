# CLAUDE.md – Riley app

A household puppy log for Riley. The iPad runs it as a wall console, and two phones log with one tap. It's hosted on GitHub Pages, with live sync through Firebase Firestore (free Spark plan).

## Read first
- **`GUIDELINES.md` is the source of truth for behaviour.** It comes from Riley's trainer. Toilet-trip timing, on-screen cues ("Outside", "Busy busy", "Good") and accident wording must follow it. If a request conflicts with it, say so in the PR description instead of silently changing the behaviour.
- Never add language that scolds the puppy ("bad", "naughty", "no!") anywhere in the UI.
- **Coach suggestions must cite a source** (an entry in `SOURCES` in `coach.js`). Health and feeding advice is general guidance: phrase it as "usually / ask your vet", never as a diagnosis or a dose.

## Files
- `index.html`: markup and CSS only. There's no build step and no framework, so keep it that way.
- `app.js`: all UI logic, in sections (setup, view/tabs, people, logging, trip planner, coach rendering, health, training, photos, settings). The boot call stays at the very bottom.
- `coach.js`: **pure** suggestion engine `coach(ctx) → [{id, area, level, title, body, source, action}]`, with no DOM or storage. `area` is `food | toilet | health | training | prep`, and `level` is `do | soon | info`. `action` is either `{patch}` (merged into settings) or `{tab}`. A stable `id` lets dismissals stick.
- `planner.js`: **pure** toilet-trip rules from `GUIDELINES.md` (`nextTrip`, time-zone and quiet-hours helpers). The app and the reminder sender both use it, so a rule change goes here once, with a test in `tests/unit/`. `reminders.js` (pure) decides which phone reminders are due and which devices get them; `prefs.js` holds the per-device choices and defaults; `sw.js` is the service worker that shows pushes (it caches nothing); `scripts/reminders/send.mjs` is the GitHub Actions sender.
- `cues.js`: **pure** cue dictionary (`defaultCues(name)`, `cuesOf(settings, name)`, `normalise`, `move`). The trainer's four cues show until the owners edit them on the Train page (Cues); sitters read them in the guide. The toilet routine (sitter guide only; the Log screen no longer repeats it) stays fixed to the trainer's words. Tests in `tests/unit/cues.test.mjs`.
- `food.js`: **pure** daily food budget `foodPlan({dailyGrams, treatGrams, mealsPerDay, events, now})` (limit split into meal and treat budgets, what was eaten today, grams left, meal portion). Drives the Food sheet (tap the Meals tile on Log: bar of grams left, meals/treats bars, limit and treats-a-day steppers for owners), the one-tap Treat button in the Indoors grid, the Meals tile, the meal sheet and the coach. Tests in `tests/unit/food.test.mjs`.
- `day.js`: **pure** day summaries `countsIn(events, from, to)`, `sleepIn` (a sleep from the night before counts from midnight) and `duration(ms)`, used by the Log tiles (Wee, Poo, Sleep, Meals), and `diaryBlocks` (one block per meal, titled Meal 1, 2, 3…) for the Diary (today always open, past days fold), and `recentRepeat` (same thing within 10 minutes; `okToLog` in `app.js` asks before saving it twice). The app keeps the last 10 days of events live (`liveSince`); the Diary subscribes to an older day only while it is open. Tests in `tests/unit/day.test.mjs`.
- `poo.js`: **pure** poo diary `pooDiary(events, now) → {days, perDay, indoors, total, usual, flags}` (every poo by day, a 7-day pattern, gentle "ask your vet" flags; shown on Health, tests in `tests/unit/poo.test.mjs`).
- `routine.js`: **pure** suggested day `dayPlan(ctx) → {stage, awakeMins, napMins, blocks}` (wake to bed: toilet trips, meals, train/play/walk, naps). Age bands (`STAGES`) come from the Royal Kennel Club's puppy guidance (via Riley's plan). It re-plans from the latest logged sleep or wake and only the meals still to come. The phone home page has a Log/Day switch: the Day view lists the routine by hour, and ticking a block logs the real event (out asks Wee/Poo/Nothing). Each logged entry is matched to a block (meals, naps and play in order, trips by nearest time), which is how ticks show as done and can be unticked. The console shows the next two blocks only. **Edit times** copies the plan into a draft with four controls: the start of the day (also saved as `wakeTime`; moving it moves the day's times, bedtime stays), a show/hide switch per item type (toilet trips, meals, naps, training, play, walks, bedtime), how many of each a day (re-spaces that type evenly), and the time of every single item. Saving writes `settings/main.routineTimes` (plus `wakeTime`, and `bedtime` if bedtime is shown), which then replaces the age-band plan (it no longer shifts with the log) until **Reset to suggested** clears it. Pure helpers `spreadTimes`, `withCount`, `withStart` live in `routine.js`. Tests in `tests/unit/routine.test.mjs`.
- `share.js`: **pure** `claudeSummary(ctx)` text for **Share with Claude** (owners, on Profile): the last 14 days plus food, health, training, cues and the trainer's main rules. It is an allow-list: never pass in insurance, vet, microchip, phone, address or photo data, and `clean()` strips known private strings and people's names from free text (`hide`). If a rule in `GUIDELINES.md` changes, change its line here too. Tests in `tests/unit/share.test.mjs`.
- `photos.js`: compresses camera or gallery photos into JPEG data URLs (full ≤ 700 KB, thumb ~20 KB), and `exifTakenAt()` reads a JPEG's EXIF date. Camera photos are always today's; gallery photos take their day from EXIF, else the file's date, and the person can change it before saving. **Photos live in Firestore, not Cloud Storage**, because the Spark plan has no Storage.
- `store.js`: data layer with `subscribe(name, cb, since?, until?) / add / update / remove / setDoc (merge) / get`. Firestore when `config.js` has keys, otherwise a localStorage **demo mode**. Demo mode must keep working.
- `config.js`: Firebase config plus shared defaults.
- `firestore.rules`: if you add a collection, add it to the list there too, and add tests in `tests/rules/` (`cd tests/rules && npm test`, needs Java). Access is per person: owners sign in with Google and need a `members/<uid>` record.

## Data (`households/<code>/…`)
| Collection | Shape |
|---|---|
| `events` | `{type, at, by, byUid?, grams?, shape?, colour?, note?}` (`byUid` = auth uid of whoever logged it; a sitter may only edit or delete entries with their own uid) (`shape`/`colour`/`note` only on `poo` and `acc_poo`; `shape` = firm\|soft\|loose\|watery, `colour` = usual\|dark\|pale\|green\|red, `note` ≤ 140 chars; all optional, `""` = cleared). Types: `wee poo out acc_wee acc_poo meal treat play sleep wake walk` (`grams` on `meal` and `treat`) |
| `treatments` | `{kind: "worming"\|"flea", at, product, by}`. Next due = last + `settings.intervals[kind]` days |
| `training` | `{skill: "log", what}` (free-text training entry) · `{skill: "log", what, of: <entry id>}` (a "Practised again" reinforcement of that entry) · `{skill: "social", item, reaction: "happy"\|"unsure"}`, plus `at` and `by`. Old `name` and `crate` entries stay in the database, unshown |
| `health` | reminders `{kind, title, due "YYYY-MM-DD", done, doneAt, doneBy}` |
| `weights` | `{kg, at, by}` |
| `photos` / `photoFull` | doc id = `YYYY-MM-DD`. `photos` holds `{thumb, w, h, at, by}` and `photoFull` holds `{full}` (loaded only in the viewer) |
| `members` | doc id = auth uid. Owner: `{role: "owner", name, email, createdAt}`, written only by the owner claiming their own record. Sitter: `{role: "sitter", name, startsAt, expiresAt, inviteId, pin}`, written only by the sitter, and only if the PIN matches the invite and the dates mirror it |
| `invites` | doc id = random 22-char invite id: `{name, startsAt, expiresAt, createdAt}` (Timestamps). Owners create/list/delete; any signed-in user can `get` one by id |
| `invitePins` | doc id = the invite id: `{pin: "123456"}`. Owner-only, so knowing the link isn't enough |
| `devices` | doc id = hash of the FCM token: `{token, name, uid, prefs: {trip, treatment, photo, quiet: {on, from, to}, away?: {until: ms}}, updatedAt}`. One per phone that turned on reminders (`prefs.away.until` pauses that phone until then: the **I'm out** button in the phone header, one tap = 2 h, tap again to change, +1 h or Back home; `routeReminders` skips an away device); owners only. The sender deletes a device when FCM says its token is dead |
| `profile/main` | owner-only: `{vetPlan, vetPlanNumber, insurer, policyNumber, claimsPhone}`. Kept out of `settings` because sitters can read that |
| `meta/owners` | `{emails: [..]}` – verified Google emails allowed to be owners (max 2, lower-case). The first Google account to arrive creates it |
| `settings/main` | `members[2]`, `dogName`, `birthDate`, `arrivalDate`, `adultSize`, `mealsPerDay`, `wakeTime`, `walksFrom` (YYYY-MM-DD, set from the vet; walks appear in the routine from then), `dailyGrams` (the whole day's limit, meals + treats), `treatGrams` (grams of it set aside for treats, at most half; older households had `treatPct`, which is read as grams until they set grams), `gramsSetWeight`, `weeIntervalMin`, `bedtime`, `intervals{worming,flea}` (days; worming is set on Health, with presets 14, 28, 91 or a custom number, and flea in Settings), `train{nameLevel}`, `dismissed{id: untilMs}`, sitter-guide info: `foodBrand`, `mealTimes`, `vetName/vetPhone/vetAddress`, `microchip` (free text, shown in the sitter guide), `emergencyVetName/emergencyVetPhone`, `ownerPhones[2]` (same order as `members`), `crateNotes`, `quirks`, `cues[{word, gesture, meaning, when}]` (the cue dictionary; absent until first edited, `[]` means emptied on purpose) |

A new event type needs entries in `LABEL` and `EMOJI`, and in `OUT_TYPES` if it counts as a trip outside.

## People
There are exactly two household `members` (owners), plus any number of time-limited **sitters** (`role` "sitter", see Settings → Sitters). A sitter device is opened with `?h=<household>&i=<invite>` and a PIN; `role` is "sitter" there, the UI is cut down to Log, Diary and Guide (`body.sitter`), and the rules only let them read events and settings and write their own events. Active sitters appear as a third option in the iPad picker. Never add a screen or write that a sitter shouldn't have without updating `firestore.rules` and its tests first. Every record stores `by`. Phones log as their owner. On the iPad console, `who()` shows a picker, so any new logging action must go through `await who()`, and must handle `null` (cancelled).

## Two views – always check both
- **Phone** (< 700px or set in Settings): tab bar with Log, Diary (section id `today`), Train, Health and Photos. Settings opens from the ⚙️ button, and **Profile** (weight, vet, vet plan, insurance, microchip; `PROFILE` in `app.js`) from the photo or name in the header. Vet and microchip are edited there, not in Settings.
- **Console** (`body.console`, iPad landscape 1180×820): one screen with Log, Today, Coming up and the top coach tip. It has **no page scroll**, so check that `document.documentElement.scrollHeight <= innerHeight`. It dims from 22:00 to 06:00. **Display mode** (`body.console.display`, toggled by the Display/Log pill in the console header, remembered in `riley:display`) hides the log buttons and shows a photo carousel under the status tiles; it must also have no page scroll. On the console, Settings, Profile and the sitter guide open as overlays (`Done` closes), never by switching to phone view.
- Touch targets must be at least 44px. Logging must stay one tap on phones.

## Conventions
- British English and en-GB dates. Use the dog's name from settings, never hardcode "Riley" in logic.
- Colours come from the CSS variables (including `--p1` and `--p2` for the two people), and there's a dark theme, so never hardcode colours.
- Escape user text (`esc()`) or set it with `textContent`.
- To test locally, run `python3 -m http.server` and open `localhost:8000` (demo mode).

## How we work
- **Work comes from GitHub Issues.** Before starting, read the issue with `gh issue view <n>`. Restate the acceptance criteria and plan before editing. Keep each change to one issue.
- **Cache-busting:** GitHub Pages lets browsers reuse files for 10 minutes, so a device can load a new `index.html` with an old `app.js` (buttons that do nothing, old behaviour). Run `scripts/stamp-version.sh` after changing `app.js`, `store.js`, `coach.js`, `photos.js` or `config.js`, and commit the result. `scripts/stamp-version.sh --check` verifies it.
- **Commits** reference the issue (`Fixes #12: …`). Only push to `main` when the user says so, because GitHub Pages deploys from `main`.
- **Check your work before saying it's done:** run `python3 -m http.server 8000` and open `localhost:8000` in demo mode. Check the phone (390×844) and console (1180×820) views, check that the console has no page scroll, and look at the browser console for errors.
- **New ideas** found while working become a new issue (`gh issue create`), not scope creep.

## Design
- Design work uses the **Impeccable** skills (`/impeccable …`). `PRODUCT.md` (who the app is for) and `DESIGN.md` (the visual system, "The Kitchen Noticeboard") are the design source of truth. Read them before UI changes, and keep them updated when the system changes. `DESIGN.md` also lists known contrast gaps still to fix.
- The UI is used one-handed, in the garden, at 6am, by tired people. Prefer big targets, high contrast and calm colours, and no clever-but-slow interactions.
- Design tokens live as CSS variables in `:root` in `index.html`. If `DESIGN.md` changes a token, change it there too, and check dark mode and console night mode.
