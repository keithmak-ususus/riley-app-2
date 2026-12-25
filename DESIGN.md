---
name: Riley
description: A minimal, flat, big-target household log for a new puppy, glanceable at 6am.
colors:
  cream: "#FFFFFF"
  card-white: "#FFFFFF"
  cream-dark: "#09090B"
  card-dark: "#18181B"
  ink-dark: "#FAFAFA"
  night-bg: "#050506"
  ink: "#09090B"
  muted: "#71717A"
  line: "#E4E4E7"
  terracotta: "#18181B"   # legacy name: now the zinc-900 primary
  terracotta-on-dark: "#FAFAFA"
  terracotta-ink: "#FAFAFA"
  ok: "#36714F"
  ok-bg: "#E7F2EB"
  warn: "#8F5C10"
  warn-bg: "#FBEFD9"
  alert: "#B83A2E"
  alert-bg: "#FBE4E1"
  person-one: "#2F6DB5"
  person-two: "#A8457A"
typography:
  display:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', Roboto, sans-serif"
    fontSize: "32px"
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', Roboto, sans-serif"
    fontSize: "26px"
    fontWeight: 650
    letterSpacing: "-0.02em"
  title:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', Roboto, sans-serif"
    fontSize: "17px"
    fontWeight: 650
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', Roboto, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', Roboto, sans-serif"
    fontSize: "13px"
    fontWeight: 600
  figure:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', Roboto, sans-serif"
    fontSize: "42px"
    fontWeight: 750
    letterSpacing: "-0.02em"
  clock:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', Roboto, sans-serif"
    fontSize: "40px"
    fontWeight: 700
  title-lg:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', Roboto, sans-serif"
    fontSize: "20px"
    fontWeight: 700
  body-md:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', Roboto, sans-serif"
    fontSize: "15px"
    fontWeight: 600
  body-sm:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', Roboto, sans-serif"
    fontSize: "14px"
    fontWeight: 400
  caption:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', Roboto, sans-serif"
    fontSize: "12px"
    fontWeight: 600
  micro:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', Roboto, sans-serif"
    fontSize: "11px"
    fontWeight: 600
  mono:
    fontFamily: "ui-monospace, Menlo, monospace"
    fontSize: "14px"
    fontWeight: 400
rounded:
  chip: "999px"
  sheet: "16px"
  card: "12px"
  button-sm: "10px"
  tag: "8px"
  level: "8px"
  bar: "6px"
  pip: "2px"
spacing:
  tight: "6px"
  gap: "10px"
  pad: "14px"
  gutter: "16px"
  console-gutter: "28px"
components:
  button-primary:
    backgroundColor: "{colors.terracotta}"
    textColor: "{colors.terracotta-ink}"
    rounded: "{rounded.card}"
    height: "92px"
  button-ghost:
    backgroundColor: "{colors.card-white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.button-sm}"
    padding: "13px"
  tile:
    backgroundColor: "{colors.card-white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "14px 16px"
  tile-warn:
    backgroundColor: "{colors.warn-bg}"
    textColor: "{colors.warn}"
  tile-alert:
    backgroundColor: "{colors.alert-bg}"
    textColor: "{colors.alert}"
  nudge-calm:
    backgroundColor: "{colors.ok-bg}"
    textColor: "{colors.ok}"
    rounded: "{rounded.card}"
    padding: "14px 16px"
  chip:
    backgroundColor: "{colors.card-white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.chip}"
    padding: "8px 14px"
---

# Design System: Riley

## Overview

**Creative North Star: "The Kitchen Noticeboard"** (restyled in #55 to a shadcn-style look: neutral zinc surfaces, hairline-bordered cards, a near-black primary)**

The app is a warm, well-lit household noticeboard. It is pinned to the kitchen wall on the iPad and sits in a pocket on two phones. One clear next action, plain big figures, and everything attributed to a person so nobody has to ask "when did he last go out?". It is practical before it is cute, and calm before it is clever. It is used one-handed, in the garden, at 6am, by tired people, so nothing is small, quiet or slow.

**Type floor and two border strengths.** Nothing reads below 13px (tab labels, tags, badges) and secondary text is 14px, because the app is read at arm's length, outdoors, by tired people. Containers (cards, lists, tiles, folds, dividers) use `--line`; anything you tap or type in (action buttons, ghost buttons, inputs, steppers, chips) uses `--line-strong`, which is at least 3:1 against its surface in light (3.7), dark (3.4) and night (3.4), so a control still shows in sunlight.

**Minimal means subtraction.** Structure comes from white space, 1px borders (`--line`), consistent radii and type size. Cards, tiles and lists are bordered boxes on a plain background (the shadcn "card"), with no shadows and no tinted panels except when something needs attention. The restyle copies the *look* of shadcn/ui in plain CSS variables: there is no React, Tailwind or build step.

**Key Characteristics:**
- One next action is always the loudest thing on the screen.
- Big, tactile targets (92px on the main log buttons); two taps to log (what, then when).
- Neutral zinc surfaces and one near-black primary; status colours are soft tinted backgrounds, not alarms.
- The two household members are always identifiable by their fixed colours and initials.
- Three environments, one system: light, dark, and the iPad console's night mode (22:00–06:00).

## Colors

Neutral zinc surfaces with a near-black primary, as in shadcn/ui. Green, amber and red mean status only. Blue and magenta mean *people* only. Each action keeps its own icon colour (Wee teal, Poo brown, Meal orange and so on) so buttons can be recognised before reading.

### Primary
- **Zinc 900** (`--accent` #18181B; dark #FAFAFA; night #A1A1AA): the fill of primary buttons, the active "Log" segment indicator, the "To do" tag and the unread dot. `--accent-ink` (#FAFAFA; dark #18181B; night #09090B) is the text on it (17:1 light and dark, 7.8:1 night).
- **Accent text** (`--accent-text`, same values as the fill): links and small accent text. Kept as its own token so it can diverge later.
- **Ring** (`--ring`: #09090B; dark #D4D4D8; night #80808A): the 2px keyboard focus outline, offset 2px.

### Neutral
- **Background** (`--bg` #FFFFFF; dark #09090B; night #050506) and **Card** (`--card` #FFFFFF; dark #18181B; night #0E0E10): the page, and tiles, list boxes, inputs and ghost buttons.
- **Ink** (#09090B; dark #FAFAFA; night #C4C4CA): body text and figures.
- **Muted** (#71717A; dark #A1A1AA; night #80808A): labels, sub-text and timestamps.
- **Line** (#E4E4E7; dark #27272A; night #1F1F23): every border. **Subtle** (`--nav-pill` #F4F4F5; dark #27272A; night #1F1F23): the Log/Day segment track and the active tab pill.

### Status (each is a text colour on its own tinted background)
- **OK green** (#36714F on #E7F2EB): on track, done, accident-free.
- **Warn amber** (#8F5C10 on #FBEFD9): a trip is nearly due, a meal count is off.
- **Alert red** (#B83A2E on #FBE4E1): a trip is due or late, an accident, an error.

### People
- **Person one** (#2F6DB5; dark #6FA3E0; night #5B8CC4) and **Person two** (#A8457A; dark #E08AB8; night #C47AA2): the two household members' badges and picker buttons, from `--p1` and `--p2`. Never reused for status.

### Named Rules
**The One Voice Rule.** The near-black primary is the only accent for buttons, tabs and links (action icons have their own colours; see Action colours). If everything is terracotta, nothing is the next action.
**The Status-Is-Tint Rule.** Status is a soft tinted background with a matching text colour, never a bare saturated block, so a late trip reads clearly without shouting.
**The Token Rule.** Every colour lives in `:root` as a CSS variable, with dark and night overrides. No raw colour values elsewhere. Beyond the palette above, `--on-media` (white text on photos, person colours and dark overlays), `--scrim`, `--scrim-caption`, `--viewer-bg` and `--viewer-btn` (overlays) and `--shadow-pop` and `--shadow-modal` cover the rest.
**The People-Aren't-Status Rule.** The two person colours never carry status meaning, and status never relies on colour alone (it also has text and an icon or tag).

## Typography

**Font:** the platform system font (`-apple-system`, SF Pro Rounded where present, then Segoe UI and Roboto). No webfont is loaded, which keeps it fast and offline-safe.
**Mono:** `ui-monospace, Menlo` for the household code only.

**Character:** friendly and rounded but plain. Big tabular numerals do the heavy lifting.

### Hierarchy
- **Display** (750, 30px phone / 42px console, tracking −0.02em, tabular numerals): the tile figures, such as "in 12m" and "3 of 4".
- **Headline** (700, 30px phone / 34px console, tracking −0.02em): the dog's name. The console clock is 40px bold, tabular.
- **Title** (650, 16–17px): card and tip headings, buttons.
- **Body** (400, 16px default, line-height about 1.45 in text blocks): sentences, the toilet routine, coach text.
- **Label** (600, 14px; 13px for tab labels and tags; section headings 15px uppercase with +0.06em tracking, muted): field labels, sub-lines, group labels, source credits.

### Named Rules
**The Number-First Rule.** A figure someone must read from across the kitchen is Display weight with tabular numerals; its explanation is a quiet Label beneath it.

## Layout

Single column on phones (under 700px) with a fixed five-tab bar (Log, Diary, Train, Health, Photos), a 16px side gutter, and 10px gaps between tiles and buttons. Tiles sit two across; the log buttons sit three across. Settings opens from the ⚙️ button, not a tab.

The **console** (iPad landscape, 1180×820) is one screen with **no page scroll**: a two-column grid (1.25fr / 1fr, 28px gap) holding Log, Today, Coming up and the top coach tip. Figures grow (tile figure 42px) and the indoor log buttons become one row of six. Long lists scroll inside their own box (timeline about 27vh, upcoming about 20vh) so the page itself never does. From 22:00 to 06:00 it switches to the night palette.

**Display mode (console):** a view-only variant for the wall iPad. The log buttons are replaced by a photo carousel (newest first, then back through the weeks, 12s per photo with a 1s cross-fade, caption "Wk n · date") that fills the height left under the status tiles (measured in JS, so the page never scrolls); tile figures grow to 46px; the Display pill turns terracotta and reads "Log" to get back. At night the photos are dimmed. On the console, Settings and the sitter guide open as full-screen overlays with a Done button, so the view never switches.

**Follow-ups: one pattern (#52).** Anything that asks "tell me more" is a **bottom sheet** (thumb-reachable): grab handle, title, content, then one footer row (**Cancel** left, primary right; cancel-only sheets use one full-width Cancel). It covers who is logging, when, accident type, wee/poo/nothing, poo condition, meal grams, photo day and edits. Buttons are at least 48px. A sheet always sits above any toast. **Toasts** are only for confirmations with Undo: short, at the bottom above the tab bar (within thumb reach), never a question. **Logging stays one tap (#50):** Wee, Poo and Meal save on the first tap. Poo then opens a sheet for shape, colour and a note; Meal opens the grams sheet (target, fed, left). Both are optional: the poo sheet saves what was picked and closes after 20 s of no taps, and the meal sheet has Skip. **Change time** sits in the sheet, and holding a button still logs something earlier.

**One home per fact (declutter, #48 and the second pass).** Each screen has one job:
- **Header:** the name and age only (no countdown to arrival). The demo banner lives at the top of Settings.
- **Log:** four compact tiles, two by two: **Last wee**, **Last poo** and **Asleep/Awake since** (the time is the big figure; today's tally is the small line, and it says so when the last one was yesterday) and **Meals today** (with grams). **Add a note** is a full-width outlined button under the log buttons. There is no next-trip time: the owners never used it, because his wake-up time varies. All log buttons stay visible without scrolling at 390×844. The banner above them appears only when something needs doing. Time since the last poo is the Poo diary's job (#46), and the Nap button says whether he is asleep.
- **Diary (phone):** the day grouped around its meals. One card per meal (Meal 1, Meal 2…, time, grams) with one muted line of counts for everything up to the next meal, then the individual entries. Today is always open; on past days the cards start folded and a tap opens them (a small arrow says so), and three tiles above them give the whole day: Wee, Poo, Sleep. Arrows step through previous days; the tab always opens on today, at the newest entry (until the page is touched; after that it never moves by itself), and the day arrows stay at the top while scrolling. Card headings carry a 16% tint and a 5px edge in the meal colour (`--c-meal`), or the nap colour for the block before the first meal, so they stand out from the entries; heading text stays ink. **Notes of the day** is a neutral-headed box at the very bottom of every day (who wrote it, no time). A small pencil marks each entry that can be edited, and a past day ends with **Add something missed** (what, then the time, which starts empty); the card holding a new or moved entry opens. The console keeps the plain list of today's entries.
- **Health:** Coming up, the **Poo diary** (a 7-day pattern line, gentle "ask your vet" flags, then every poo by day with its shape, colour and note; tap to edit; three days shown, the rest behind one button) and the treatments list stay visible. **Weight**, **Add a reminder** and **Done** are folded rows (tap to open). There is no Food card: grams are on the Meals tile and in the meal sheet.
- **Train:** the training log, then Socialisation with every group closed (the "n of m" counts are the summary).
- **Update bar:** a filled full-width bar under the header, "Update available / Tap to refresh"; on the console it floats at the bottom centre so the page never scrolls. **Loading:** the log buttons are faded and the tiles blank until the log has loaded, never false zeros.
- **Double log question:** when the same thing was logged within 10 minutes, a small dialog says who logged it and when. "Don't log" is the filled button, "Log it again" the outlined one. Otherwise it isn't shown.
- **Profile:** opened by tapping the photo or name in the header (a › after the age hints at it). One card each for the dog, vet, emergency vet, online emergency vet, vet plan, insurance and microchip; each line is a small label over the value, with Call, Open or Copy beside it (the online vet password is dots until Show, and hides again on leaving). Edit turns the page into a form. Not shown to sitters. **Share with Claude** sits under the first card and opens a sheet with the exact text, then Copy and Share.
- **Settings:** folded sections (This device, Household, Reminders, Sitters, Puppy, Food, Toilet, Flea & tick, Sitter guide details), then Save. A fold is a bordered card with a 48px header and a +/– mark.
- **Console:** unchanged layout.

Spacing rhythm is tight and consistent: 6px between pips, 10px between tiles and buttons, 14–16px card padding, 16px page gutter (28px on the console).

## Elevation & Depth

Flat. `--shadow` is `none`; cards are separated by a 1px `--line` border. Only the toast and sheets sit above the page (sheets have a border and a scrim; the toast keeps `--shadow-pop`).

### Named Rules
**The Flat Rule.** Bordered cards, no drop shadows, no glow. If something needs to stand apart, give it space or a border.

## Shapes

Quietly rounded, one dominant radius. Tokens: `--radius` 10px (cards, tiles, log buttons, banners), `--r-ctl-lg` 10px, `--r-ctl` 8px (inputs, buttons, segments), `--r-sm` 6px, `--r-sheet` 14px (bottom sheets, top corners only), `--r-pill` 999px (chips and tags).

## Components

### Action colours
Each log action has its own icon colour so it can be recognised before reading: Wee teal, Poo brown, Accident red, Meal orange, Nap indigo, Play green, Walk purple (`--c-wee`, `--c-poo`, … with lighter dark and night values). Only the icon (and the Wee/Poo tint) uses it. The label always stays, so colour is never the only cue. These hues avoid the two person colours (blue, magenta) as far as possible and are used for action icons only, never for status.

**Nap / Woke up is the one solid button.** It fills with calm blue (`--nap-bg`) while he is awake and amber (`--wake-bg`) while he is asleep, so his state is readable from across the room; the icon and label change too, so colour is not the only cue. Text on the fill is at least 4.5:1 in light, dark and night. The Day view's Woke up button uses the same amber.

### Icons
One set of hand-drawn inline SVG line icons (`<symbol id="i-…">` sprite at the top of `<body>`): 24px grid, 1.75 stroke, round caps, `currentColor`, so they follow light, dark, night and the white-on-terracotta buttons. Never emoji (they differ per device and read as childish). Add a new icon as another `<symbol>`; keep the same stroke.

### Primary log button
- **Shape:** 12px corners, at least 88px tall on phones (64px for the indoor row, 72px on the console). A 22–26px line icon above the label.
- **Colour:** Wee and Poo use a 12% tint of their action colour with a matching 45% border and a 34px icon; "Nothing" and the Indoors actions are outlined (1.5px `--line`). Labels are always ink.
- **Behaviour:** a line icon and a 15–16px label; pressed state scales to 96%. Long-press (about 0.5s) opens the "When?" sheet; a tap logs "now".

### Tile
- **Style:** a bordered card (`--card`, 1px `--line`, `--radius`), 12px 14px padding. A quiet 14px label, a 28px Display figure (38px on the console, 46px in display mode), a muted sub-line.
- **States:** `warn` and `alert` swap to the tinted status background and colour the figure.

### Nudge (the next-action banner)
- **Style:** calm is plain 19px ink text with no background; warn (amber) and alert (red) are tinted banners. On the console it grows to 20px.

### Coach tip
- **Style:** hairline above, a title with a small level tag (solid primary "To do", amber "Soon", green "Good to know"), a short body and a muted source credit. Actions and "Not now" are at least 44px.

### Chip and tag
- **Style:** outlined pill (1px `--line`) for counts; tags are small tinted status pills (over, soon, ok).

### Tab bar
- **Style:** a fixed bottom bar on the card colour with a 1px top border (`--nav-bg`, `--nav-line`), five buttons, each a 24px line icon over a 12px label. The active tab is ink and bold on a subtle pill (`--nav-pill`); a small primary-colour dot marks something to do.

### Header
- **Style (phone):** a full-width band on the page colour (`--hdr`) with a hairline below: a 52px avatar (the latest photo, or the paw logo until there is one), the dog's name at 28px bold, the age line, and two 44px round icon buttons (console, settings). The console header stays compact and flat so the screen fits without scrolling.

### Reminders (Settings)
- **Style:** a quiet block in Settings: one sentence of explanation, a full-width "Turn on reminders" button, then (once on) four 44px checkbox rows, the quiet-hours times (hidden when quiet hours are off) and two ghost buttons ("Show a test notification", "Turn off"). Notifications themselves are plain: the dog's name and one neutral sentence from the planner, never scolding, with the paw icon.

### Sitters
- **Invite sheet (owner):** link in a read-only field, the PIN at 40px bold with wide tracking, Share link / Copy PIN, Done. **Sitter list:** hairline rows with name, dates and status, "Link & PIN" and Revoke (44px).
- **PIN screen (sitter):** the same quiet single-column page as sign-in; the PIN box is 28px, centred, wide-tracked. **Sitter app:** the normal Log and Diary, a thin bordered bar ("Hi Jess · your access runs until 13 Nov"), and a three-tab bar (Log, Today, Guide). No Settings, Health, Train or Photos. The iPad picker shows a sitter as a third button in `--p3` (a neutral brown), never a person colour.

### Toast
- **After a poo:** a larger toast asks "How was it? (optional)" with Firm / Soft / Loose / Watery chips (one tap saves the shape) and "More…" for colour and a note. It dismisses itself after 10s.
- **Style:** inverted pill (ink background, page-colour text), 10px corners, with underlined Undo or Edit actions; floats above the tab bar, and never blocks the buttons beneath it (only its own actions are tappable).

### Modal / sheet
- **Style:** dimmed backdrop; a 16px-cornered hairline-bordered card; large buttons (min 48–56px); the person picker uses the person colours.

### Inputs
- **Style:** 1px line border, 10px corners, 12px padding; labels are 14px muted above.

## Do's and Don'ts

### Do
- **Do** keep every touch target at least 44px, and the main log buttons far larger.
- **Do** make the next action the largest thing on the screen, using Display figures with tabular numerals.
- **Do** show status with a tinted background *and* words or an icon.
- **Do** keep it minimal: icons only on the tabs and log buttons, hairlines over boxes, space over decoration.
- **Do** use the CSS variables for every colour, and check the dark and the console night modes after any change.
- **Do** keep the console to one screen, with no page scroll, at 1180×820.
- **Do** write neutral, kind copy. An accident is just an accident.

### Don't
- **Don't** add a second accent colour, or use the person colours for status.
- **Don't** put raw colour values outside `:root`.
- **Don't** add shadows, card fills, glow, emoji or coloured side borders.
- **Don't** use "bad", "naughty" or "no!" anywhere, or any language that scolds the puppy.
- **Don't** hide the primary action behind a menu or a multi-step flow. Logging is the button, then "when?" with "Just now" first, and nothing more.

### Contrast status
Re-measured after the restyle (#55): every text pair is at least 4.5:1 in light, dark and night (ink 11.7–19.9; muted 4.8, 7.8 and 5.2 on the page; status text on its tint 4.7–7.1; navigation 4.8–7.8; primary fill and its text 7.8–17). The Log/Day segment uses ink text on its subtle track (muted would be 4.4:1). Re-measure after any colour change.