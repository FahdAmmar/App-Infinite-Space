# Phase 30: canvas tools and presentations

Six items from [`features.md`](../features.md), all optional to use and all saved without changing the storage version (still 3). Every new field is omitted when it has its default value, and a bad value is dropped when a canvas is read.

## Guide lines while dragging

- Drag a card (or a selection) near another card and a thin line shows where an edge or the middle lines up. The pull range is 6 screen pixels at any zoom.
- The card snaps onto the line **when you let go**, in the same undo step as the drag. During the move the card follows the pointer exactly.
- Groups are not guide targets, the lines stop above 4,000 cards, and with *Snap to grid* on the grid does the aligning.
- The math (`alignment-guides.ts`) loads on demand and is warmed up when the browser is idle, so the first drag right after opening a page may have no lines.

## Undo history list

- Command palette: *Show undo history*. A panel lists the latest steps by name, newest first: *Moved 3 cards*, *Added a connected card*, *Deleted a card*, and so on.
- Click a step to go back to the state right after it. Dimmed rows above the current one are steps you undid; click one to redo up to it. *Start* is the earliest state still held in memory (up to 100 steps).
- Names come from comparing the canvas before and after each step (`history-labels.ts`), so no operation has to register a name. The comparison runs only while the panel is open and waits 150 ms after the last change.
- Escape closes the panel; opening it closes the dates panel, which sits in the same place.

## Typed connections

- A connection can now mean *Supports*, *Contradicts*, *Causes*, or *Example of*, besides the existing *Blocks* (a dependency). Pick it in the connection's properties.
- The connection shows a small icon chip with the meaning's name. Choosing a meaning on a connection that still has the default look also suggests a color and line style (dashed for *Contradicts*, dotted for *Example of*); a look you already customised is never changed.
- Only *Blocks* has an effect on status or the critical path. The others describe how ideas relate.
- Saved as an optional `relation` on the connection. Unknown values are dropped on load.

## Right-click menu

The empty-canvas menu now also offers *Add checklist here* (`K`), *Add shape here* (`S`), and *Add YouTube video here* (`Y`).

## Presentation 2.0

- **Speaker notes:** select a group and fill *Speaker notes* (up to 2,000 characters). In a presentation press `S` to show or hide them; they are hidden at the start because the screen may be shared.
- **Stopwatch:** starts with the presentation, shown as `m:ss` (or `h:mm:ss`), with a pause and resume button. It is computed from timestamps, so a throttled background tab does not drift.
- **Slide order:** command palette *Arrange slide order…* opens a list with move up and move down buttons (keyboard and screen reader friendly). Each move is one undo step. Slides you never moved follow the ordered ones in reading order; *Reset to reading order* clears the saved order.
- Saved as optional `notes` and `slide` on each group.

## HTML slide deck

- Command palette: *Download slides as an HTML deck*. It saves `<workspace>-slides.html`, one slide per group in presentation order. Without a group you get a message instead of a file.
- The file works offline with no network requests and no libraries. It moves with the arrow keys, Space, Page Up/Down, Home, End, `N`/`P`, or the buttons; `S` shows the notes; the address keeps the slide number (`#2`); printing puts one slide on each page.
- Each slide is a picture of one group, its cards, and the connections between them. A hidden text list gives screen readers the cards' text. The page carries the interface language and direction (right to left for Arabic).
- Text in the notes and titles is escaped, and palette colors are checked before they reach the stylesheet.

## Checks

- 52 new unit tests (1,360 in 136 files): guide math, history steps and labels, connection meanings and the saved format with hostile values, slide order and notes in the store and the codec, and the deck builder (escaping, no external requests, direction).
- `e2e/phase30_canvas_tools.py`: 36 checks in Chromium, including opening the downloaded deck as its own page.
- Size budgets after this phase: first load 169.9 of 170 KB, editor route 137.4 of 138, Arabic dictionary 24.4 of 26 (raised on purpose), CSS 13.2 of 14.
- Not done in this phase: collapsing and nesting groups, the freehand pen, drill-down, saved viewpoints, cross-workspace backlinks, a background per workspace, file handlers, a worker for export and import, fuzz tests, and Firefox/WebKit runs. See `features.md`.
