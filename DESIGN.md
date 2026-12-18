---
name: AudioMod
description: A late-night sound tool for one browser tab. Slowed, reverb, volume and EQ around a dust orb that is the Start/Stop button.
colors:
  night: "#05050c"
  indigo-glow: "#5846e6"
  teal-glow: "#3fd6c2"
  pool-indigo: "#6856ff"
  text-moon: "#ecebf7"
  value-lavender: "#dcdaf0"
  label-mist: "#b4b2cf"
  caption-dusk: "#9d9bb8"
  fill-deep: "#4b3fd6"
  fill-bright: "#7a6ff5"
  eq-line: "#b9b2ff"
  eq-fill: "#8b7cff"
  dust-violet: "#6f63ff"
  dust-lilac: "#c9a8ff"
  pill-ink: "#0e0c20"
  mark-white: "#ffffff"
typography:
  value:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    fontFeature: "\"tnum\" 1"
  label:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
  message:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
  caption:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 400
    fontFeature: "\"tnum\" 1"
  web-title:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 500
  web-label:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
  web-button:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 500
  web-text-button:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
  web-caption:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    fontFeature: "\"tnum\" 1"
rounded:
  bar: "7px"
  bar-slim: "5px"
  mark: "2px"
  focus: "8px"
  pill: "999px"
  orb: "50%"
spacing:
  popup: "20px"
  group-gap: "10px"
  pool: "16px"
  row-gap: "14px"
  label-gap: "6px"
  inline-gap: "12px"
  pill-gap: "8px"
  message-gap: "22px"
components:
  orb-button:
    size: "120px"
    rounded: "{rounded.orb}"
    backgroundColor: "transparent"
  slider:
    height: "14px"
    rounded: "{rounded.bar}"
    backgroundColor: "{colors.fill-bright}"
  slider-slim:
    height: "10px"
    rounded: "{rounded.bar-slim}"
    backgroundColor: "{colors.fill-bright}"
  slider-value:
    textColor: "{colors.value-lavender}"
    typography: "{typography.value}"
  slider-label:
    textColor: "{colors.label-mist}"
    typography: "{typography.label}"
  text-button:
    textColor: "{colors.label-mist}"
    typography: "{typography.label}"
    rounded: "{rounded.focus}"
    height: "36px"
    padding: "0 4px"
  text-button-hover:
    textColor: "{colors.mark-white}"
  message-pill:
    backgroundColor: "{colors.pill-ink}"
    textColor: "{colors.text-moon}"
    typography: "{typography.message}"
    rounded: "{rounded.pill}"
    padding: "8px 14px"
  light-pool:
    backgroundColor: "{colors.pool-indigo}"
    padding: "{spacing.pool}"
---

# Design System: AudioMod

This file describes the **extension popup** designed in Stage 3 (steps 6–7, approved by the user on 2026-12-15). The mockups are in the private Claude Design canvas "AudioMod popup redesign" (pages 6.1–6.8 and "7 States"); the decision history is in `docs/DESIGN_PLAN.md`. Product requirements stay in `docs/PRODUCT.md`. The website (step 10) shares these colours, type and motion character, but not the popup's layout; where it differs is in "Website" under Components. Outside that section, sizes, layout and the Do's and Don'ts are the popup's.

## Overview

**Creative North Star: "The Night Orb"**

AudioMod is something you open for a few seconds in a dark room with music playing. The popup is near-black, lit from the top by an indigo glow and from the bottom corner by a faint teal one. At its centre is a single object: a sphere of fine dust that is the only button you need. Resting, the dust is condensed into a small, softly lit moon. Started, it atomizes into a slowly changing cloud of indigo, violet and teal, and the controls drift in beneath it. The orb never reacts to the music; it shows this tab's state and settings: its tempo follows the speed, and its spread and echo follow the reverb.

Everything else is quiet. There are no boxes, borders, wordmark, status text or tab title. Groups of controls sit on faint pools of light with no edges. Text appears only when something needs the user, as one short pill over the blurred part it is about. Motion is springy but calm, and it stops completely under "reduce motion".

The popup is the deliverable here. Rejected along the way, and not to come back: glass panels with borders, a play or stop icon on the orb, a ring around the orb, a spinning globe, a wave-shaped slider, value bubbles on the EQ, warning colours on messages, a status line under the orb.

**Key Characteristics:**
- One object (the orb) carries the on/off state; no words for normal states.
- Near-black with indigo light; teal used sparingly (the far corner glow, the focus ring, a few dust specks).
- Inter at small sizes (13 px values and labels, 11 px captions), tabular numbers.
- No containers: light pools, space and labels do the grouping.
- The popup is 360 × 600 px and never changes height between states.

## Colors

A night palette: one near-black ground, indigo-violet light, white-lavender text, and teal as the rare second accent.

### Primary
- **Indigo Glow** (#5846e6): the light that falls from the top of the popup (a radial gradient at 55% strength, fading by 60% of the height). Also the orb's soft glow while on.
- **Slider Fill** (#4b3fd6 → #7a6ff5): the filled part of every slider, a left-to-right gradient up to the value.
- **EQ Line** (#b9b2ff) and **EQ Fill** (#8b7cff, 55% at ±12 dB fading to 0% at the 0 dB line): the equalizer curve and the area between it and the 0 dB line.

### Secondary
- **Teal Glow** (#3fd6c2): the faint glow in the bottom-right corner (18% strength), the keyboard focus ring, and about one in seven dust specks.

### Tertiary
- **Dust** (#b9b2ff, #8b7cff, #6f63ff, #3fd6c2, #c9a8ff): the five colours the orb's dots take while on. Off, the dots are grey-lavender, lit from the top left (from about #605e7a in shadow to #e0deff where lit).

### Neutral
- **Night** (#05050c): the popup's ground.
- **Light Pool** (#6856ff at 22% in the centre, 8% at 45% of the way out, 0% at 78%): the edgeless elliptical pool under each control group.
- **Moon Text** (#ecebf7): message text.
- **Value Lavender** (#dcdaf0): slider values (0.85, 45%, 120%).
- **Label Mist** (#b4b2cf): labels (Speed, Reverb, Volume, Equalizer) and the Reset all text.
- **Caption Dusk** (#9d9bb8): the EQ frequency scale and the "Hz · ±12 dB" note.
- **Track** (white at 16%): the unfilled part of a slider. **Default mark** (white at 40%): the 1 px tick at 1.00 (speed) and 100% (volume). **End mark** (#ffffff): the 3 px value mark at the end of the fill.
- **Pill Ink** (#0e0c20 at 82%, border white at 14%): the message pill's background.

### Named Rules
**The No Warning Colour Rule.** Problems are told in words, in the same quiet pill and colours as everything else. No red, amber or yellow anywhere in the popup.

**The Teal Is Rare Rule.** Teal marks focus and lives in the far corner and a few dust specks. It is never a fill, a text colour or a button colour.

## Typography

**Font:** Inter (SIL Open Font License), shipped inside the extension as font files; no font is loaded from the internet. Fallback: `system-ui, sans-serif`. Inter is plain and very legible at 11–13 px, and its tabular figures keep changing numbers from jumping.

### Hierarchy
- **Value** (400, 13 px, tabular figures, Value Lavender): the slider readouts. Speed shows a bare number ("0.85", no "×"); reverb and volume show a percent ("45%", "120%").
- **Label** (400, 13 px, Label Mist): control names and the Reset all button.
- **Message** (400, 13 px, Moon Text): the one-line problem pill, at most about 36 characters.
- **Caption** (400, 11 px, tabular figures, Caption Dusk): the EQ frequency scale (60, 150, 400, 1k, 2.4k, 15k) and the units note "Hz · ±12 dB" (above the curve's top right: the frequency unit and the gain range).

There is no heading, wordmark or large display text in the popup.

## Layout

- **Popup:** 360 px wide and a fixed 600 px tall in every state (Chrome resizes a popup instantly when its content height changes, so the height never changes). Padding 20 px on all sides; content is 320 px wide.
- **Order, top to bottom:** the orb row (the 120 px orb centred, Reset all at the top right), then the Slowed and reverb group (speed, reverb), the Volume row, and the Equalizer group, 10 px apart. With everything showing, content ends at about 572 px.
- **Off:** only the orb shows, moved down 220 px to the vertical centre of the popup. The controls keep their place in the layout but are hidden.
- **Inside groups:** the Slowed and reverb pool has 16 px padding and 14 px between its two sliders; each slider has its label row 6 px above the bar. The Volume row is one line: label and its reset arrow (68 px), slim bar, value (38 px, right-aligned), 12 px apart, 12 px × 16 px padding. The Equalizer pool has 14 px × 16 px padding, an 8 px gap, a 296 × 140 px curve, and the frequency scale under it.
- Every control is visible at once, with no scrolling and no folded sections (Constraint in `docs/DESIGN_PLAN.md`).

## Elevation & Depth

Flat. There are no shadows and no borders around groups. Depth comes only from light: the indigo glow at the top, the teal glow in the corner, the light pools under each group, and the orb's own glow while on. The orb is the only thing that looks three-dimensional (its dots are shaded by depth and, when condensed, by a light from the top left).

**The No Box Rule.** Control groups never get a border, a card or a frosted panel. If a group needs more separation, the pool gets a little stronger, not an edge.

## Shapes

- Slider bars are rounded rectangles with fully round ends: 14 px tall (7 px radius) for speed and reverb, 10 px tall (5 px radius) for volume.
- The message pill is a full capsule (999 px radius). The focus outline on text buttons has an 8 px radius.
- Light pools are ellipses with no edge at all (a radial gradient that reaches 0% inside the group's box).
- The orb is round; its button is a 120 px circle and its drawing can reach about 141 px across at full reverb.
- The EQ curve is a smooth monotone curve (Fritsch–Carlson) through the six band points: it passes through every point without overshooting it. Points are white dots with a 5 px radius (10 px across).

## Components

### Orb
*The signature component and the only button that matters: a sphere of dust that starts and stops AudioMod on this tab.*
- **Build:** a real `<button>` (120 × 120 px, transparent) with a `<canvas>` (170 × 170 px, drawn at the device pixel ratio, `aria-hidden`) for the dots. About 900 dots; while on, 70% are near the surface and 30% inside.
- **Name:** "Start AudioMod on this tab" when off, "Stop AudioMod on this tab" when on. No icon or text on the orb, ever.
- **Off (condensed):** the dots pack into a small solid sphere about 52 px across (dot radius 1.0–1.3 px), lit softly from the top left; every dot rests on the surface, so there are no holes, and dots on the far side stay dark. Each dot has a fixed resting place (an even golden-angle layout), so the off orb looks identical every time.
- **Hover and keyboard focus:** the orb springs about 7% larger with a small bounce. Focus also shows the focus ring (2 px Teal Glow, 4 px offset).
- **Start:** the sphere atomizes: every dot springs outward to its free place (slight overshoot, then settle) and shrinks to fine dust (radius 0.35–1.0 px); colour flows from the centre to the edge; the indigo glow comes up.
- **On:** no rotation. The cloud slowly changes shape (soft bulges form and melt, a gentle stretch and squash) and each dot drifts over the surface on its own axis. **Speed sets the tempo** (0.5× moves at half pace, 2× at double). **Reverb sets the spread:** the cloud grows from about 84 to 106 px across, up to 45% of the dots move to faint outer layers that repeat the shape 0.45 s and 0.9 s later (the echo), and up to 35% fade out. Changes follow a slider within about 0.4 s. Volume and EQ do not affect the orb.
- **Stop:** the dots spring back to their resting places, the colour drains, the glow fades.
- **Unavailable (can't run here):** dots at 35% strength, no hover response; the button stays focusable but is marked `aria-disabled` and ignores presses, and is described by the message pill.

### Sliders
*Speed, reverb and volume as a slim filled bar: the fill is the value.*
- A real `<input type="range">` styled as the bar: 14 px tall (10 px for volume), track white at 16%, fill Slider Fill gradient up to the value, a 3 px × bar-height white end mark as the thumb, with 2 px corners.
- Default marks: a 1 px tick (white at 40%, extending 3 px above and below) at 1.00 on speed and at 100% on volume.
- Label above (speed, reverb) or to the left (volume); value at the right in Value type.
- Ranges, as today: speed 0.5–2 in steps of 0.05; reverb 0–100%; volume 0–200%.
- Every slider has `aria-valuetext` with its unit: "0.85 times", "45%", "120%".
- **Disabled:** 40% opacity, default cursor. **Focus:** 2 px Teal Glow outline, 2 px offset. Sliders follow the pointer instantly (no easing while dragging).

### Equalizer curve
*One curve through six points, filled to the 0 dB line.*
- 296 × 140 px area; faint vertical band lines (white at 6%), a dashed 0 dB line (white at 18%, dashes 3 and 4 px); the curve in EQ Line, 2.5 px; EQ Fill between it and the 0 dB line (none when flat); six white points, 5 px radius.
- ±12 dB range; bands 60 Hz, 150 Hz, 400 Hz, 1 kHz, 2.4 kHz, 15 kHz.
- No value bubble while dragging; the point being dragged or focused gets a soft halo (EQ Line at 40%, fading out). Each point is a real slider underneath for the keyboard and screen readers, with `aria-valuetext` such as "2.4 kHz, +2 dB".

### Light pool
*The group surface: an edgeless pool of indigo light under each control group.*
- A radial-gradient ellipse (62% × 64% of the group's box) of Light Pool colour: 22% at the centre, 8% at 45%, 0% at 78%. No border, no radius, no shadow.

### Reset all button
*A plain text button, top right.*
- Label type in Label Mist, 36 px tall, 4 px side padding, no border or background; white on hover; focus ring 2 px Teal Glow with an 8 px radius. Disabled (and hidden) while off. Pressing it glides every value back to its default (1.00, 0%, 100%, flat EQ) in 0.25 s.

### Per-control reset
*A small grey arrow beside a changed value.*
- Each sits right after its control's label: Speed, Reverb, Volume, and Equalizer (one for all six points). Its base sits on the label's baseline, and showing it never moves anything.
- It shows only while that control is away from its default (1.00, 0%, 100%, flat), so a fresh popup shows none; while hidden it can't be focused. It is hidden by visibility, keeping its place, so showing it never moves or rebuilds anything (a display toggle beside the EQ sliders interrupted their drags in Chrome).
- A 10 px counter-clockwise arrow (an open circle with a small chevron head at the top), 1.6 px stroke in Caption Dusk, in a 16 px button 4 px after the label; Value Lavender on hover; the 2 px Teal Glow focus ring with an 8 px radius.
- Pressing it puts that control (or the whole EQ) back to its default at once and moves the focus to its slider. Named for what it does: "Reset speed to 1.00", "Reset reverb to 0%", "Reset volume to 100%", "Reset equalizer to flat". Hidden for speed while speed can't change on the tab.

### Message pill
*The only text that appears on its own, and only for a problem.*
- A capsule in Pill Ink with a 1 px white-14% border, 8 × 14 px padding, a 14 px info icon (EQ Line stroke) 8 px before the message in Message type. One line, at most about 36 characters. Under the orb it sits 22 px below the orb.
- It sits over the part it is about, which blurs (3 px) and dims (55%) and becomes truly disabled. The pill is a live status (`role="status"`) linked to the affected control with `aria-describedby`.
- Messages in use (wording approved 2026-12-15). Over the speed row while on: "Speed is fixed on live streams", "Speed can't change on this page", "Speed couldn't change. Try again", "Restart AudioMod to change speed", "Speed couldn't be reset", "AudioMod couldn't stop. Try again". Under the orb while off: "AudioMod can't run on this page" (the orb dim and unavailable), "Stop the other capture, then retry", "AudioMod couldn't start. Try again", "Speed couldn't be restored here", "AudioMod couldn't load. Reopen it". A message about a condition stays while it is true; one about a failed action stays until the next action on that part; none disappears on a timer. Normal notes (no player yet, speed applies to every player) get no pill.
- If a message is ever too wide (a fallback font, zoom), it wraps evenly inside the popup rather than running off the edge.

### Popup states
- **Off (inactive tab):** only the orb, centred and condensed. Only the orb is focusable. Hidden status: "AudioMod is off for this tab".
- **Starting:** the orb atomizes and rises to the top; the groups blur in top to bottom. Hidden status: "Starting AudioMod on this tab".
- **On:** the full popup. A fresh start shows the defaults (1.00, 0%, 100%, flat EQ). Hidden status: "AudioMod is on for this tab"; after a Reset all that fully worked, "Settings reset to defaults" until the next Start or Stop.
- **Stopping:** the controls go away first, then the orb sinks back to the centre and condenses. Hidden status: "Stopping AudioMod".
- **Can't run on this page:** the orb dim and unavailable (focusable, presses ignored), one pill under it; nothing else is focusable.
- **Speed unavailable (for example a live stream):** only the speed row blurs, with its pill; reverb, volume and EQ keep working.
- **On, no player yet:** looks the same as On, with no message; speed is a tab setting and applies when a player starts. Hidden status: "No player yet; speed applies when one starts".
- **Popup reopened during a session:** everything shows at once with this tab's values; no Start animation.

### Motion
State-driven only; nothing reacts to the music.
| What | Motion | Time |
| --- | --- | --- |
| Orb hover / focus | spring to 107% (stiffness 300, damping 11) | about 0.4 s |
| Start, orb | spring outward (stiffness 140, damping 13, slight overshoot); colour from the centre out | about 0.9 s (colour 0.8 s) |
| Start, rise | orb moves from the centre to the top, `cubic-bezier(.34, 1.2, .5, 1)` | 0.75 s |
| Start, controls (blur rise) | each group fades in from a 6 px blur and drifts up 14 px; opacity and blur `ease-out` 0.45 s, drift `cubic-bezier(.2, .8, .2, 1)` 0.55 s; delays 0.22, 0.30, 0.38 s | done by about 0.85 s |
| Start, Reset all | fades in, `ease-out` | 0.4 s after 0.35 s |
| On | shape changes at the set speed; reverb spread and echo | follows settings in about 0.4 s |
| Stop | controls fade out (0.2–0.22 s), then the orb sinks back (`cubic-bezier(.45, 0, .2, 1)`, 0.7 s after 0.15 s) and condenses (stiffness 170, damping 22) | about 0.85 s |
| Sliders and EQ | follow the pointer | instant |
| Reset all | values glide to defaults, ease-out cubic | 0.25 s |
| Message | blur and fade in or out | 0.2 s |
| Reduce motion | no morphing, drift, blur, drift-up or spring; every change is a 0.15 s fade; the orb is a still picture (the reverb spread still shows, standing still) | 0.15 s |
The orb animates only while the popup is open (one `requestAnimationFrame` loop drawing one canvas) and stops when it closes.

### Website
*The player page (`src/`). Everything not listed here is as in the popup: colours, light, pools, slim bars, the EQ curve, the orb's dust, the focus ring.*
- **Layout:** one column from 320 px (at most 448 px wide), side padding at least 16 px and never inside the safe areas. From 768 px, once a file is loaded: two columns (at most 896 px), player left, effects right. The page scrolls once a file is loaded; there is no fixed height. No pull-to-refresh. Pools have 20 px padding.
- **First page:** only the "Choose an audio file" button, centred. No orb, heading or explanatory text (the `h1` is visually hidden). It doesn't scroll or bounce; pinch zoom works.
- **With a file:** orb picture, song name with "Change file" under it, the Playback row, then the effects (speed and reverb, volume, Equalizer).
- **Type:** song name 18 px medium in Moon Text, wrapping even mid-word; labels and values 15 px; main button 15 px medium; "Change file" 14 px; times, EQ scale and EQ note 12 px tabular Caption Dusk. The message pill stays 13 px.
- **Effect sliders:** label and value above the bar, including volume, which keeps the popup's 10 px slim bar. The printed value is `aria-hidden`; the slider's `aria-valuetext` speaks it. Every effect, speed included, changes as the slider moves. The one exception is a song on iPhone or iPad that is too long to decode: its speed changes when the slider is let go.
- **Per-control reset:** the popup's arrows, after Speed, Reverb, Volume and Equalizer. On touch screens each is a 44 px target, the icon at its bottom left by the label, and its row grows to 44 px so it doesn't overlap the slider or the EQ handles.
- **Tab title:** "AudioMod", then "Night Drive · AudioMod" (the song name first) once a file is loaded.
- **Orb picture:** the popup's dust as a picture, not a button (`aria-hidden`), 180–300 px (56% of the window width). Condensed while paused, atomized while playing; tempo follows speed, spread follows reverb.
- **Main button:** a capsule in Fill Deep with white text, at least 44 px tall, 24 px side padding; Indigo Glow on hover; 96% scale while pressed (none under "reduce motion").
- **Text button ("Change file"):** Label Mist, Moon Text on hover, no background, 8 px radius; 32 px tall, 44 px on touch screens.
- **Files:** a chosen file replaces the song only once the browser can read it; until then, and if it can't, the loaded song is untouched. A file dropped on the page does nothing (no drop-to-load; the browser is stopped from opening it).
- **Playback row:** Play is described by the song name (an `h2`), and is disabled at 40% while the loaded file can't be read. A 48 px Fill Deep circle with a solid white 20 px play or pause icon (Indigo Glow on hover, pressed like the main button), 14 px before the slim scrubber, centred on the bar; elapsed and total time under the bar. While the scrubber is dragged, the bar and the elapsed time follow the finger; the song seeks when it is let go. At most 384 px wide. One group, named "Playback".
- **Touch targets:** 44 px on touch screens: buttons, slider inputs (the drawn bar stays 14 or 10 px), EQ columns and point handles. A vertical swipe on a slider or an EQ column scrolls the page; an EQ point handle drags.
- **Message pill:** the popup's pill, in the flow (under the button, or under "Change file"), with `role="alert"`; nothing blurs. 18 px radius, balanced lines if it ever wraps.
- **Icon:** the orb at rest: a sphere of lavender dots lit from the top left, on Night with an Indigo Glow (fewer, larger dots at 16 to 48 px). One picture for the extension, the favicon, the home-screen icon and the system's media controls; drawn by `docs/redesign/prototype/icons.py`.
- **Messages:** the problem, then what to do, no full stop, one line at 320 px, never the word "upload": "Not an audio file. Choose another", "That file is empty. Choose another", "File over 200 MB. Choose another", "Couldn't play this file. Try again", "Can't read this file. Choose another".

## Do's and Don'ts

### Do:
- **Do** keep the popup at 360 × 600 px in every state, with every control visible and no scrolling.
- **Do** let the orb alone show off, starting, on and stopping; give screen readers the same through the orb's name and a visually hidden status line.
- **Do** show text only for a problem, in one message pill of at most about 36 characters, over the blurred and disabled part it is about.
- **Do** give every slider `aria-valuetext` with its unit ("0.85 times", "45%", "120%", "2.4 kHz, +2 dB").
- **Do** use a real `<button>` for the orb and real `<input type="range">` elements for every slider and EQ point.
- **Do** hide controls with `visibility: hidden` (or `hidden`/`inert`) while off, so Tab and screen readers skip them too.
- **Do** show the 2 px Teal Glow focus ring on every focusable element.
- **Do** honour "reduce motion": 0.15 s fades only, and a still orb.
- **Do** ship Inter as local font files.

### Don't:
- **Don't** put a play, stop or any other icon or text on the orb, or a ring around it.
- **Don't** make the orb or anything else react to the music.
- **Don't** wrap control groups in boxes, borders, cards or frosted glass.
- **Don't** use warning colours (red, amber, yellow) for messages.
- **Don't** add a wordmark, a status line, the tab's title or always-on notes.
- **Don't** add "×" to the speed value.
- **Don't** show a value bubble on the EQ while dragging.
- **Don't** change the popup's height when starting or stopping.
- **Don't** load fonts or anything else from the internet.
