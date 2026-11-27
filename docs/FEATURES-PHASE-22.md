# Phase 22: Linking ideas, faster capture, and safer data

What this phase adds, how it works, and its limits. The roadmap marks are in [features.md](../features.md); the
browser checks are `e2e/phase27_inbox_trash.py` (34) and `e2e/phase28_ideas.py` (30).

## Linking ideas

- **Idea links:** write `[[Card title]]` in a card's text and it becomes a chip that jumps to that card.
  `[[Workspace/Card title]]` opens a card in another workspace. A name with no card is drawn dashed and creates
  the card when clicked. Text cards draw the chips; sticky notes, checklists, and link and image descriptions are
  scanned too, so they count as links even though they show plain text.
- **No new saved field:** a link is ordinary text and the target is worked out from the current card names every
  time it is drawn, so renaming or deleting a card shows the link as unresolved instead of pointing at the wrong
  card. The saved-data version stays the same. Names match ignoring case and repeated spaces; when two cards share
  a name, the older one wins.
- **Typing `[[`** opens a list of card names (arrows and `Enter` or `Tab` choose, `Esc` closes only the list).
- **Mentioned in:** the properties panel lists the cards that link to the selected card, and what it links to.
- **Tag manager** (`Ctrl+K`, "Manage tags…"): every tag with its count, rename (merges when the new name already
  exists), delete, or filter by it. One undo step per change. The tag field also suggests existing tags.

## Capture and sort

- **Move to workspace** (right-click or `Ctrl+K`): the cards, their group members, and the connections between them
  are saved into the other workspace first, below its content, and only then removed here. A failure never loses a
  card; the worst case is a copy. Locked cards stay where they are.
- **Sort your Inbox** (dashboard, appears when the Inbox has ideas): one idea at a time goes to a workspace
  (keys `1`–`9` pick the nine most recent), is skipped, or is deleted after a confirmation.
- **Share and shortcut:** the installed app accepts shared text and links (`share_target`, a plain GET, so no
  server) and saves them to the Inbox; the app icon has a "New idea" shortcut that focuses the capture field.
  Shared text stays plain text.
- **Fix:** a new Inbox idea now takes the first free grid cell. It used to count cards, so after sorting some away
  it could land on top of another one.

## Review

`Ctrl+K`, "Review ideas…": cards not edited for 14, 30, or 90 days (finished ones excluded), cards with no
arrow and no idea link, and a button that jumps to a random old card. It uses the edit times every card already has.

## Safer data

- **Trash:** deleting a workspace moves it to the Trash for 30 days with its canvas and pictures. The toast has
  Undo; the Data window lists the Trash with Restore and Delete forever. Expired items are removed on startup.
- **Snapshots:** `Ctrl+K`, "Save a snapshot" keeps a full copy of the workspace (the newest 10 per workspace). From the
  dashboard card menu you can restore one; a safety snapshot of the current canvas is taken first, so a restore can
  itself be undone. A snapshot is a hidden workspace entry, so picture cleanup sees it and keeps its images.

## Look, language, and engineering

- **Real thumbnails:** dashboard cards draw each card in its own color with text-like lines. A workspace shows them
  after its next save; until then it keeps the earlier look.
- **Arabic:** the canvas panels (zoom, minimap, getting-started list) now sit on the mirrored side, and the palette
  finds commands by Arabic words, ignoring diacritics and hamza forms. **Fix:** since Phase 21 the cards were drawn
  off-screen in Arabic (the canvas layer inherited `direction: rtl`, which moves absolutely placed cards by one canvas
  width). The coordinate layer is now left to right and each card's contents read right to left; `phase28` checks it.
- **CSP report log:** the page keeps a small in-tab list of content-security reports (directive and origin only) and
  adds it to "Copy diagnostics" in the Data window. The policy is still report-only.
- **Bundle:** the properties panel, tag manager, move dialog, review panel, Data window, and Snapshots window load
  on first use. Budgets and sizes are in [TESTING.md](TESTING.md).

## Not in this phase

Collapsing or nesting groups (needs a saved field and care with presentation, layout, progress, and export),
backlinks from other workspaces, and a snapshot restore from inside the editor. See [LIMITATIONS.md](LIMITATIONS.md).
