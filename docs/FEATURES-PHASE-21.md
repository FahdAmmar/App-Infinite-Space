# Phase 21: Arabic, capture, and image export

What this phase adds, how it works, and its limits. The roadmap marks are in [features.md](../features.md); the
checks are `e2e/phase21_arabic.py`, `phase22_a11y.py`, `phase23_export.py`, `phase24_keyboard.py`,
`phase25_capture.py`, and `phase26_pins.py`.

## Arabic, right to left

- **Switch:** the language button in the dashboard header and the editor top bar. The choice is saved and the page
  reloads once, so the dictionary, the page direction, and the font are set before the first paint.
- **How it is built:** every interface string is written in English in the code and passed through `t('…')`, with
  `tn(count, one, other)` for singular and plural and `tRich` for sentences that hold an element such as `<kbd>`.
  Text is its own key, so a missing translation shows the English text rather than a blank. The Arabic dictionary
  (`src/i18n/messages-ar.ts`, about 810 entries) is a separate file loaded only for Arabic.
- **Layout:** Tailwind logical classes (`ms-`, `pe-`, `start-`, `text-start`, `rounded-s`) mirror the page.
  The canvas keeps its coordinates; only the interface chrome and card contents mirror.
- **Font:** Cairo (Arabic glyphs only) is second in each font stack, so Latin text keeps IBM Plex. Letter spacing is
  turned off in Arabic because it breaks the joined letters.
- **Dates and numbers** use `ar-u-nu-latn`, so digits match the zoom readout and the canvas.
- **Offline:** the Arabic dictionary and font are not precached; they are cached the first time Arabic is used.

## Capture and structure

- **Inbox:** the *Capture an idea* field on the dashboard adds a sticky note to an *Inbox* workspace (created on
  the first capture) without opening it. Ideas fill a four-column grid. Nothing is written if the Inbox canvas cannot
  be read or holds damaged items. Link: *Open your Inbox*.
- **Keyboard mind map:** `Alt+Enter` adds a connected card to the right of the selected card, `Alt+Shift+Enter` a
  card below, linked to the same parent. Both work while you type (the text is saved first), avoid covering other
  cards, keep a sticky note's color, and are one undo step. The palette has the same two commands.
- **Pinned workspaces:** *Pin to top* in a card's menu; pinned cards stay first whatever the sort order.

## Export as an image

Palette: *Download the canvas as an image (PNG)* and *…as a vector image (SVG)*. The SVG is built by the app
(`canvas-svg.ts`) from the saved data, with all text escaped; the PNG draws that SVG on a canvas at 2x, scaled down
above 8,192 px or 40 megapixels. It matches the current theme. Pictures are embedded (up to 60 MB in total).

## Test tooling

`npm run test:coverage` enforces a coverage floor; `npm run csp:preview` serves `dist/` with the policy enforced;
`e2e/phase22_a11y.py` runs axe-core (WCAG 2.0/2.1 A and AA) on the dashboard, a dialog, the editor, and the
palette in English and Arabic.
