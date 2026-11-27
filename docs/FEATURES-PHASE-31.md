# Phase 31: collapsing groups, saved views, cross-workspace backlinks

Three items from [`features.md`](../features.md), plus fuzz tests. This phase raises the canvas storage version from 3 to **4** (two new optional fields). Version 1 to 3 canvases still open unchanged, and a canvas that uses neither feature looks the same on disk as before, apart from the version number.

## Collapsing groups

- Every group header has a chevron button. Collapsing turns the group into a single bar: its cards and their connections are hidden, and a small badge on the bar shows how many cards are inside. Expanding brings everything back exactly as it was.
- Nothing is deleted or moved. The cards stay members of the group, so moving or deleting the collapsed group behaves as it always did (deleting frees the cards where they were).
- Command palette: *Collapse the selected group(s)*, *Expand the selected group(s)*, *Collapse all groups*, *Expand all groups*. Each is one undo step with a readable name in the history list (*Collapsed a group*, *Expanded 3 groups*).
- A collapsed group does not capture cards dropped on it, and a hidden card is never released from it when other cards move or resize.
- **Find, outline and links open the group for you.** Jumping to a card inside a collapsed group (find bar, outline, review lists, `[[links]]`, `?card=` deep links; they all go through one jump function) expands that group first, then frames the card.
- **Select all skips hidden cards**, so a delete never reaches something you cannot see.
- **Presentations expand collapsed groups** when they start (one undo step, with a message): a collapsed slide would be an empty bar.
- **Exports show groups open.** PNG/SVG, the standalone page, and the workspace thumbnail draw every group at its full size, because collapsing is a screen-tidying choice, not a content change.
- Saved on the group as optional `collapsed` and `expandedHeight`. While collapsed, the stored height is the bar height and `expandedHeight` remembers the real one. A group whose collapsed state cannot be restored on load (missing or invalid `expandedHeight`) opens as a normal group instead of staying a bar nobody can reopen.
- Not part of this phase: **nesting** (a group inside a group). It changes the membership rules, slide order and progress roll-ups, and needs a design decision first.

## Saved views

- Command palette: *Saved views…* opens a dialog. Type a name and *Save view* to keep the current position and zoom (up to 20 per workspace, names up to 60 characters). Each row has *Go to*, *Rename*, and *Delete* (with a confirmation).
- *Go to view: …* commands appear in the palette for each saved view. Going to a view records where you were, so `Alt+←` returns to it, as with jumping to a card.
- Views belong to the canvas, so they travel with export files, backups, duplicates, snapshots, and moves out of the Inbox. They are **not** part of undo history: changing the camera is not editing the content.
- Saved as an optional `viewpoints` list on the canvas, written only when there is at least one. Damaged entries are dropped on load and counted, duplicate ids and extra entries beyond 20 are discarded.
- The logic lives in `utils/viewpoints.ts`, loaded only with the dialog and the palette, so the editor's first load does not pay for a rarely used feature.

## Backlinks from other workspaces

- A card that other workspaces link to with `[[This workspace/This card]]` now lists those mentions in its properties panel under *Mentioned in other workspaces*. Click one to open that card in its workspace.
- Matching is by workspace name and card title (both ignoring case and extra spaces). If two cards share a title, the link points to the older one, so only that card lists the mention. If two workspaces share a name, both may list the same mention.
- Nothing extra is saved. The index is built in memory from the other workspaces the first time it is needed (about 250 ms after selecting a card), cached per workspace, and rebuilt only for a workspace that changed. With a single workspace nothing is read at all.
- Unreadable workspaces are skipped quietly. A card needs a **title** to be linkable, as for local links.

## Fuzz tests

- `canvas-codec.fuzz.test.ts` and `workspace-package.fuzz.test.ts` feed thousands of seeded, mutated files to the readers: wrong types, deleted keys, duplicated ids, huge numbers, truncated or random text, and `__proto__` keys. The guarantee: reading never throws, always returns a consistent canvas (unique ids, no dangling connections, real group parents, finite numbers), is stable when saved and read again, and never pollutes `Object.prototype`.
- Seeds are fixed, so any failure can be replayed. The codec tests respect the real contract: the storage guard `isStoredCanvas` runs first, then the codec checks every item inside.
- No defect was found in the production readers. The tests did, however, catch the import path dropping saved views (see below).

## A bug the tests caught while building this

Importing a workspace file rebuilt the canvas without its saved views, so views would have vanished silently on import. Every place that reads a canvas and writes it back must pass `viewpoints` on. `commitWorkspace` now **requires** the field in its type so the compiler flags any future omission, and `viewpoints-preserved.test.ts` covers capture, move, Inbox sorting, export/import, and salvage.

## Checks

- 90 new unit tests (1,403 in 145 files, up from 1,313 in 135): the collapse rules, the codec for version 4 with old-shape and hostile input, the store actions, the saved-views logic, the backlink index and its loading hook, jump-into-collapsed-group, history labels, `viewpoints-preserved.test.ts`, and the two seeded fuzz suites. Two existing assertions changed on purpose: the saved version number (3 to 4) and the "newer file version" example in the import tests.
- `e2e/phase31_collapse_views.py`: 27 checks in Chromium, covering collapse and expand, the badge, undo and redo, a reload, the palette commands, select-all, the find bar opening a collapsed group, every saved-view action, and a mention from another workspace.
- All 31 browser flows were run on the final code. Two failed on the first full run and neither was a product defect: `phase4_persistence.py` hard-coded the saved version 3 (now 4), and `phase29_connect.py` left the page 500 ms after an edit and relied on the best-effort save on page close, which also fails intermittently on the original build (1 of 3 runs). It now waits for the 800 ms autosave. After the fixes `phase4` passed 44 of 44 and `phase29` passed 30 of 30 in three runs; the other 29 flows passed in the full run.
- Size budgets: first load 169.4 of 170 KB, editor route 138.0 of 138 (no room left), Arabic dictionary 24.1 of 26, entry CSS 13.2 of 14. The editor budget was the reason saved-views code lives in a separate lazy file.
- Typecheck, lint, build, `deploy:check` (49 checks), `docs:check`, and the coverage floor pass. `npm audit --omit=dev` reports 0; the full audit reports the 9 known development-only findings described in [SECURITY.md](SECURITY.md).
- Not done in this phase: nesting groups, the freehand pen, drill-down, a background per workspace, file handlers, a worker for export and import, a level-of-detail mode, visual snapshots, and Firefox/WebKit runs. See `features.md`.
