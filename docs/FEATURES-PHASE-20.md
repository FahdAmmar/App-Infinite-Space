# Dates, smart columns, and dependencies added in Phase 20

Continues [FEATURES-PHASE-19.md](FEATURES-PHASE-19.md). Back to the [README](../README.md) and [FEATURES.md](FEATURES.md).

Phase 20 adds three optional saved fields, so canvases and export files move to **version 3**. Version 1 and 2 data opens
unchanged. An older build refuses version 3 data and keeps a backup, instead of re-saving it without the new fields.
See [LIMITATIONS.md](LIMITATIONS.md).

| Timeline | Blocked and critical path |
| --- | --- |
| ![Timeline panel with an overdue column and weekly columns](screenshots/timeline.png) | ![Cards joined by a Blocks connection with Blocked and Critical badges](screenshots/critical-path.png) |

## Due dates

Select a card and use **Due date** in its properties, or the command palette (*Due today*, *Due tomorrow*, *Due in one
week*, *Clear due date*; they work on a whole selection).

- A date is a plain calendar day (`YYYY-MM-DD`), not a moment in time. Thursday stays Thursday wherever the file is opened,
  and a daylight-saving change cannot move it. Groups have no due date.
- The badge sits half outside the bottom edge of the card, so it never covers the text or the tags. It says what it means in
  words and with an icon, never by color alone: *Overdue · Nov 5*, *Today*, *Tomorrow*, or a short date.
- A card that is **done** (status done, or a checklist with every item ticked) is never overdue, whatever its date.
- In the date field, only a complete valid date is applied. A half-typed date does not erase the old one; use **Clear**.

## Timeline

Command palette: *Show timeline of due dates*. It shows the dated cards in weekly columns (weeks start on Monday).

- **Overdue** (late and not done) is its own first column, oldest first.
- Then **This week** and the weeks after it: at least 4, widening to the last due date, at most 12. Cards beyond that go
  to **Later**. An empty week is shown as *Nothing due*, so you can see the gap ahead.
- Cards finished in an earlier week are not listed; they are counted in the header, with the cards that have no date.
- Click a card to select it and zoom to it. `Esc` closes the panel.
- The view is computed from the canvas and nothing is stored. Closed, it costs nothing.

## Smart columns

Select a group and choose **Smart column** in its properties: *Off*, *To do*, *In progress*, or *Done*.

- Any card whose center is dropped inside the group takes that status. *To do* means no status, so dropping a card there clears
  its status. The change is part of the same undo step as the move.
- It also applies when cards join a column another way: pasting into it, or resizing the group around them.
- Leaving a column does not change the status, and turning the setting on does not rewrite cards already inside.

## Dependencies

Select a connection and choose **Blocks (must finish first)** under *Meaning*. The card it starts from has to be done before
the card it points to can start.

- A blocked card shows a **Blocked** badge until every blocker is done (a card that is itself done is never blocked).
  The connection shows an hourglass chip.
- Command palette: *Highlight the critical path of dependencies*. The longest chain of unfinished cards that block each
  other is drawn thicker, and its cards get a **Critical** badge. With no durations, "longest" means the most cards
  left. Ties are broken by reading order, so the result does not flicker. Finish a card and the path shrinks.
- The project overview gains a **Needs attention** list: overdue cards, cards due within 3 days, blocked cards, and a warning
  when dependencies form a loop (cards in a loop wait for each other). Each row selects those cards and zooms to them.
