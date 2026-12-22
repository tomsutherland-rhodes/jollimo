# Jollimo Pocket — UI acceptance checklist

**Working draft · 23 December 2026**

These are the rules worth taking from a review of [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) and turning into acceptance checks for Jollimo Pocket.

This is a **checklist, not a new visual identity**. Jollimo's paper, ink, type, colour and product rules remain authoritative. Desktop Jollimo stays unchanged. If a generic recommendation conflicts with Jollimo's existing design or with a reader's privacy, Jollimo wins.

Scope: the phone Pocket shell, its reader, bottom sheets, reading-set slips and offline states. Not a native app rewrite, not teacher admin on mobile, not XP, badges or streaks.

## 1. Take these

### Accessibility — the first gate

- [ ] Text and UI contrast meet at least **4.5:1** in both Paper and Lamp themes.
- [ ] Every control has a visible `:focus-visible` state; focus is never removed without a replacement.
- [ ] Icon-only controls have accessible names; icons are SVG, not emoji used as controls.
- [ ] Sheets are dialogs with an accessible name, focus moves into them when opened and returns to the trigger when closed.
- [ ] A sheet traps focus while open, closes with Escape/Close, and does not let focus drift to the page behind it.
- [ ] Meaning does not rely on colour alone; status is written as text as well as shown by colour.
- [ ] `prefers-reduced-motion` removes or shortens non-essential transitions without removing the final state.
- [ ] The page can be used at **200% text zoom** and with increased system text size.

### Touch and one-handed use

- [ ] Every interactive target is at least **44×44px**, with at least **8px** between separate actions.
- [ ] Primary actions sit in the thumb zone: Continue reading, Save note and sheet Close.
- [ ] Nothing important depends on hover.
- [ ] Safe-area insets are respected on the top bar, bottom action strip and sheets.
- [ ] Tapping a word, quote or note opens the right sheet without accidentally selecting surrounding text.
- [ ] A sheet does not dismiss accidentally while the reader is typing; an explicit Close or a deliberate swipe is required.

### Navigation

- [ ] Pocket uses no more than **five** primary destinations. The intended set is only **Read**, **Notes**, **Text settings**.
- [ ] Back behaviour is predictable: browser Back, Android Back and the in-app back control do not trap the reader.
- [ ] Every reading set, notification and offline copy has a deep link back to the exact text.
- [ ] Returning from a sheet leaves the reader at the same line and scroll position.

### The full-screen reader

- [ ] At phone widths there is no horizontal scroll and no desktop masthead, footer or margin column.
- [ ] Body text remains comfortable at default size (Jollimo's reading type, not a generic 16px reset), at narrow widths and when system text is enlarged.
- [ ] Essential text — titles, buttons, lens chips and sync states — wraps, expands or has an accessible full-value path. Nothing important is clipped with an ellipsis.
- [ ] The top bar is minimal: back, current title and one concise meta line.
- [ ] The bottom action strip does not cover the last lines of the text, and its controls are reachable with one hand.
- [ ] Pinch zoom is not disabled. Text can be selected where the reader expects selection.

### Bottom-sheet notes

- [ ] Bottom sheets use one shared host. A thread, composer or settings sheet never opens inside another sheet.
- [ ] The visible sheet has a title, a close affordance and a meaningful focus target.
- [ ] The Save button stays reachable above the on-screen keyboard.
- [ ] Opening the note sheet from a word shows the anchored quotation and preserves the word anchor.
- [ ] A failed save keeps the entire draft in the textarea, says what happened, and offers retry without retyping.
- [ ] Save states are explicit: **Saved on this device · waiting to sync**, **Saving…**, **Saved**, and a short specific error when the server rejects it.
- [ ] Do not submit a note while an IME is composing text; honour `compositionstart` / `compositionend`.
- [ ] Closing with an unsaved draft warns the reader, or keeps a recoverable draft. Removing a queued note offers undo where practical.

### Forms and feedback

- [ ] Every field has a visible label. A placeholder is not the label.
- [ ] Errors appear beside the relevant field, explain what to do, and keep the reader's input.
- [ ] Helper text is shown before a problem, not only after a failed save.
- [ ] Loading, empty, offline, queued, syncing, saved and rejected states all have visible copy; none is a silent spinner.
- [ ] Buttons show progress and are protected against double submission without hiding what is happening.
- [ ] Deleting or discarding anything is reversible where the consequence is small, or confirmed where it is not.

### Performance and stability

- [ ] Cover images and sheet media reserve their space so opening Continue reading does not shift the page.
- [ ] Images below the fold are lazy-loaded; covers use an appropriately sized modern format.
- [ ] Decorative motion never blocks reading, saving or closing.
- [ ] Opening a sheet or changing from Paper to Lamp does not jump the reading position.
- [ ] A slow network cannot leave the reader staring at an inert button; the queued-save state appears immediately after the local write.

### Test matrix

Check each new Pocket surface at:

| Check | Sizes / settings |
|---|---|
| Narrow phone | **360×640** |
| Default phone | **390×844** |
| Large phone | **430×932** |
| Text scaling | **200% zoom / larger system text** |
| Motion | normal and `prefers-reduced-motion: reduce` |
| Themes | Paper and Lamp |
| Network | online; failed request; offline → reconnect |
| Input | keyboard open; IME composition active; sheet close and Back |

No horizontal overflow, clipped essential text, lost draft, unreachable control or trapped focus is a pass with a known exception. Record any accepted exception in the PR or test notes.

## 2. Leave behind

Do **not** import these from the generic generator:

- generated colour palettes or font pairings; Jollimo already has its paper, ink, serif and sans decisions;
- "Educational App" styling such as claymorphism, playful colours, mascots or gamification;
- landing-page conversion patterns, hero layouts, social proof and growth prompts;
- progress-green dashboards, badges, XP, streak pressure or ranking language;
- a generated `MASTER.md`, a new CSS variable system or a new component kit;
- animation presets or icon packs as dependencies.

Its generator is aimed at choosing a visual direction. Jollimo already has one. Take the mobile UX checks, not the look.

## 3. Where to use it

Use this checklist in the PR for the `/pocket` shell and again for the reader, notes sheet and offline cache. The first implementation checkpoint is the Continue-reading screen at phone widths, with a desktop-unchanged screenshot check.

Source note: review of [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill), README and `SKILL.md`, read 23 December 2026. This document is our distilled acceptance list, not a copy of its generated design system.
