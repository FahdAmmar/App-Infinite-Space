# Phase 33: theme color palettes

You can now choose the colors of the whole app, on top of dark, light, follow-the-system, and high contrast. No saved canvas data changes, so the storage version stays as it is and older canvases open unchanged.

## What you can do

- Pick one of six palettes: **Ember** (the original colors, the default), **Ocean**, **Forest**, **Lavender**, **Blossom**, and **Graphite** (a neutral grey accent). Each palette tints the page, the cards' surfaces, the borders, the accent color, and the default color of connections.
- A palette works with every mode. Each has its own dark and light values, so Ocean in light mode is a pale blue-grey page with a deep blue accent, not the dark colors inverted.
- Choices apply at once and are remembered on this device. The saved palette is applied before the first paint, so a reload does not flash the original colors.
- Sticky-note colors and the colors that mean something (danger, success, tag and connection colors you choose yourself) do not change with the palette.

## Where it is

- **Dashboard and editor top bar:** a *Theme colors* button (the palette icon) next to the light/dark button opens a small panel with a preview of each palette, drawn in the colors of the current mode. The panel stays open so palettes can be compared. Arrow keys move between palettes, `Esc` closes it and returns focus to the button.
- **Phone:** the dashboard header has no room for another button (the same reason the language switch is hidden there), so the palettes are in the *Theme colors* section of the *Data & backup* dialog. In the editor, the command palette has one *Color palette: …* command per palette (the one already applied is left out). The command titles do not start with the word "theme" on purpose, so searching for *theme* still finds the light/dark switch first.

## How it works

- `data-palette` on `<html>` is a second axis next to `data-theme`; the original palette has no attribute and no CSS block, so the base values in `src/styles/index.css` stay its only source. The other palettes are `[data-theme][data-palette]` blocks in the same file, placed before the high-contrast blocks so that high contrast still wins for borders, text, and the light background, plus one block per palette and mode that keeps the palette's accent in high contrast.
- The choice is the `palette` field of the saved interface settings (`infinitespace:v1:ui`). A value the app does not know falls back to the original palette. The inline script in `index.html` knows the same list and ignores anything else.

## Checked by tests

- Every palette in both modes, and with high contrast, is tested for contrast from the real CSS (`src/lib/palette.test.ts` applies the cascade itself): text 7:1, muted text and the accent 4.5:1 on the page and on both surfaces, text on accent buttons 4.5:1, connection colors 3:1, and 7:1 for text, muted text, and accent in high contrast.
- The picker previews are compared with the real colors, so they cannot drift. The first-paint script is run in a test, and the CSP hash in `vercel.json` is compared with the script on every test run.
- `e2e/phase35_palettes.py` runs the whole flow in a browser, including arrow keys, no flash before the app code loads, the phone and Arabic layouts, and axe color-contrast checks with the panels open.

## Also changed

- The bundle budget for the first load went from 170 to 173 KB and for the entry CSS from 14 to 14.5 KB (the feature costs about 1.7 KB and 0.7 KB gzip; the first-load budget had no room left before it).
- The decorative 3D backdrop follows palette changes like it follows light and dark.
