# Phase 23: Connecting ideas, faster capture, and a weekly habit

What this phase adds, how it works, and its limits. The roadmap marks are in [features.md](../features.md); the
browser checks are `e2e/phase29_connect.py` (30). Everything is frontend only: no server, no account, and nothing
leaves the device.

## Connecting ideas

- **Related ideas:** the properties panel of a card lists up to five cards that share words or a tag with it and are
  not connected yet. Each row has *Go to*, *Connect*, and (for notes and text cards) a `[[ ]]` button that appends a
  link to the card's text. Matching is local: words are normalized (case, diacritics, hamza forms, the Arabic definite
  article and the final ta marbuta), weighted by how rare they are across the canvas, and compared by cosine
  similarity; one shared tag is enough on its own. It runs on a deferred copy of the canvas so typing stays smooth.
- **Link preview:** hovering (mouse) or focusing a `[[link]]` chip shows the target's title, start of its text, tags,
  status, and due date after a short delay, without leaving your place.
- **Idea map:** the dashboard button *Idea map* (two or more workspaces) draws every workspace as a node and every
  `[[Workspace/Card]]` link as a line. Dashed lines mean every link on it points at a card that does not exist. The
  list under the drawing is the readable version of the same data. It reads your canvases when opened and stores nothing.
- **Group cards by tag** (command palette): one group per tag, cards laid out in a grid, placed to the right of the
  existing content. It works on the selected cards, or on the whole canvas when nothing is selected. A card with several
  tags goes to its first tag; locked and untagged cards are left alone. One undo step.

## Capture and search

- **Dates in words:** type `friday`, `next friday`, `in 2 weeks`, `بعد أسبوعين`, `الأحد القادم`, or `Nov 25` in the
  palette with cards selected to set their due date; the due-date field of a card takes the same words; and an Inbox idea
  ending in such a phrase is saved with that due date (you can switch it off before saving). A bare weekday means the next
  one after today, `next` means that day in the following week (weeks start on Monday), and a day and month without a year
  means this year, or next year if it has passed. A phrase that is not understood is reported, never guessed.
- **Search filters:** the find bar understands `status:`, `tag:`, `type:`, `due:` and `has:` next to plain words, for
  example `status:doing due:<7d` or `-has:connection`. `due:<7d` includes overdue cards. An unknown key or value is searched
  as an ordinary word. The bookmark button saves the query; saved searches appear in the palette to run or delete (up to 20,
  kept in `localStorage`, shared between workspaces).
- **Back and forward:** after jumping to a card (outline, find, review, `[[link]]`), `Alt+Left` returns to where you were,
  with the same selection, and `Alt+Right` goes forward again; a small *Back* pill does the same on touch screens. A find
  session records one step, not one per keystroke. The history is not saved with the canvas.

## Review and output

- **Weekly review:** *Review ideas* now has a *Weekly review* button (also in the palette): Inbox, overdue, due in the next
  7 days, forgotten for 30 days, unconnected cards, then a summary of what was finished this week. Empty steps are skipped.
  Nothing is stored.
- **Print or save as PDF:** a printer button on the overview, outline, and timeline panels prints a clean titled copy
  using the browser's print dialog. There is no PDF library.

## Limits and what is not here

- Matching does not understand Arabic broken plurals (`أفكار` is not matched to `فكرة`) and is not a language model.
- The link preview is for mouse and keyboard focus; a tap on touch screens still jumps to the card.
- **Group cards by tag** uses the first tag only, and the new groups sit to the right of the canvas rather than where
  the cards were.
- Voice dictation was left out on purpose: the browsers' speech recognition usually sends audio to the vendor's servers,
  which conflicts with the app's no-network promise.
- Still on the roadmap: typed connections (supports, contradicts, ...; needs a saved field), an undo history list,
  alignment guides while dragging, collapsing and nesting groups, Presentation 2.0, and a level-of-detail mode.
