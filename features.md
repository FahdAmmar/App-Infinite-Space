# Features

Every feature we have worked on or planned, in plain words, grouped by what it helps you do. ✅ means it is built **and** its
automated checks pass; ⬜ means it is not built yet. Counts: 103 done, 17 not done. Details live in
[docs/FEATURES.md](docs/FEATURES.md) (what the app does today), [docs/LIMITATIONS.md](docs/LIMITATIONS.md) (known gaps), and one
file per later phase (listed at the end).

## 1. Workspaces and the dashboard

- ✅ **Workspaces:** create, rename, recolor, duplicate, and delete separate boards (name, description, color, icon).
- ✅ **Search and sort workspaces:** by name or description; ignores case, accents, and Arabic diacritics.
- ✅ **Search inside all workspaces:** typing on the dashboard also lists matching cards; a hit opens the card.
- ✅ **Blank by design:** a new workspace is always an empty canvas; there is no template picker, so you decide what to build.
- ✅ **Real thumbnails** of each canvas on its dashboard card, with item count and last-modified time.
- ✅ **Pinned workspaces:** pin your favorites so they are easy to reach.
- ✅ **30-day Trash:** a deleted workspace can be restored for 30 days.
- ✅ **Snapshots:** named restore points (newest 10 per workspace), restored from the dashboard after a safety copy.
- ✅ **Idea map:** one picture of your workspaces and the `[[Workspace/Card]]` links between them, and a *Cards* tab that draws every card, connection, and `[[link]]` across all workspaces as a graph (phase 32).
- ⬜ **Background and card style per workspace.**

## 2. The canvas

- ✅ **Infinite canvas:** pan, zoom, fit all, zoom to selection, minimap, Hand tool, pinch-to-zoom on touch.
- ✅ **Sticky notes and text cards:** 8 note colors, resizable, edited in place.
- ✅ **Select, move, resize, duplicate, delete** one or many cards, with a floating toolbar above the selection.
- ✅ **Connections:** curved, straight, or stepped lines; solid, dashed, or dotted; arrows; colors; labels. Drag from a dot to another card, or use the Connect tool.
- ✅ **Create while connecting:** dropping a connection on empty canvas makes a new connected card.
- ✅ **Reattach a connection** by dragging either end to another card or side.
- ✅ **Groups:** a titled frame; cards dropped inside move with it; group titles stay readable when zoomed far out.
- ✅ **Tags:** up to 8 per card, shown as chips; a tag manager (rename, merge, delete) and tag suggestions while typing.
- ✅ **Filter by tag:** click a tag and everything without it fades.
- ✅ **Properties panel:** edit text, color, tags, size, and style of the selected card or connection.
- ✅ **Status ring:** none, in progress, or done, shown by shape and not by color alone.
- ✅ **Lock a card** so it cannot be moved, resized, or deleted by accident.
- ✅ **Layers:** bring to front or send to back; groups always stay behind cards.
- ✅ **Align and distribute** selected cards, and optional **snap to grid**.
- ✅ **Undo and redo** (up to 100 steps; one drag or edit is one step).
- ✅ **Size limit** of 5,000 cards and 10,000 connections per workspace, with a clear message.
- ✅ **Guide lines** that appear while dragging so cards line up with their neighbors (the card snaps onto the line when you let go).
- ⬜ **Level-of-detail mode:** draw very small cards simply on huge canvases (measure first).
- ✅ **Collapse groups:** fold a group into one bar (its cards and connections hide, a badge shows how many are inside); find, outline, and links open it for you; presentations and exports show groups open.
- ⬜ **Nest groups:** put a group inside a group (changes membership, slide order, and progress roll-ups; needs a design decision first).
- ⬜ **Freehand pen** for sketching on the canvas.

## 3. Card types

- ✅ **Image cards:** PNG, JPEG, WebP, GIF, AVIF; large pictures are shrunk and stored as WebP; looks: card, sticker, cover.
- ✅ **Link cards:** only `http` and `https` addresses; opens in a new tab.
- ✅ **Checklist cards:** up to 40 items with a progress count.
- ✅ **Shape cards:** rectangle, ellipse, diamond.
- ✅ **YouTube cards:** nothing is requested from YouTube until you press play (privacy mode, sandboxed).
- ✅ **Light Markdown in text cards:** headings, lists, tasks, quotes, bold, italic, code, links; no raw HTML.
- ✅ **New card types in the right-click "add" menu:** checklist, shape, and YouTube video.

## 4. Working fast

- ✅ **Command palette (`Ctrl/⌘+K`):** one searchable list of every action, also searchable in Arabic, with a button for touch screens.
- ✅ **Right-click menu** on the canvas, cards, and connections (long-press on touch).
- ✅ **Copy, cut, paste,** also between workspaces, keeping the connections among copied cards.
- ✅ **Paste text and links:** a pasted address becomes a link card; pasted paragraphs become cards.
- ✅ **Paste an indented list as a tree** of connected cards.
- ✅ **Mind-map keys:** `Alt+Enter` adds a connected child, `Alt+Shift+Enter` a sibling, also while typing.
- ✅ **Snippets:** save a selection and insert it in any workspace (up to 30).
- ✅ **Keyboard use:** skip link, Tab to cards, arrow keys to move, a shortcuts dialog (`?`).
- ✅ **Dates in words:** type `friday`, `in 2 weeks`, `بعد أسبوعين` in the palette, the due-date field, or an Inbox idea.
- ✅ **Back and Forward** between places you jumped to (`Alt+Left/Right`), with a Back button for touch.
- ✅ **Undo history list:** see the last steps by name and jump to any of them.

## 5. Finding and linking ideas

- ✅ **Find on canvas (`Ctrl/⌘+F`):** searches text, file names, links, and tags, steps through matches, and rings every match on the canvas (phase 32).
- ✅ **Search filters and saved searches:** `status:doing due:<7d tag:work has:link`, then save the query and rerun it from the palette.
- ✅ **Idea links:** `[[Card]]` and `[[Workspace/Card]]` become chips that jump to the card; a missing name creates it; names autocomplete.
- ✅ **Mentioned in:** each card lists the cards that link to it.
- ✅ **Link lines:** a toggle in the zoom bar (and the command palette) draws a faint dotted line for every `[[link]]` between two cards on the canvas (phase 32). Off by default; derived from the text, never saved.
- ✅ **Move a connection's ends from lists:** the connection panel has *From card* and *To card* pickers, the keyboard alternative to dragging an end (phase 32).
- ✅ **Link preview:** hover a `[[link]]` to see the card's title, text, tags, and status.
- ✅ **Related ideas:** a card suggests others with shared words or tags; connect or `[[link]]` them in one click (matches words, not meaning).
- ✅ **Links panel:** where a card goes to and comes from.
- ✅ **Outline (`O`):** a filterable list of groups and cards to jump to; also a linear view for screen readers.
- ✅ **Focus branch (`F`):** fade everything not upstream or downstream of the selected card.
- ✅ **Deep links:** `?card=<id>` opens a workspace at a card (this browser only).
- ✅ **Typed connections:** supports, contradicts, causes ("leads to"), example of; saved as an optional field.
- ✅ **Backlinks from other workspaces** on each card (*Mentioned in other workspaces* in the properties panel; nothing extra is saved).
- ⬜ **Drill-down:** a card that opens its own sub-canvas.

## 6. Planning and review

- ✅ **Due dates** with badges that say *Overdue* in words, and a **timeline** of dated cards by week.
- ✅ **Group progress:** each group shows a bar and percentage from its cards' status and checklists.
- ✅ **Project overview:** overall progress, status split, progress per group, unconnected cards, top tags.
- ✅ **Smart columns:** a group tied to *To do*, *In progress*, or *Done* sets a card's status when you drop it in.
- ✅ **Blocks connections:** blocked cards are marked; the critical path is highlighted; dependency loops are reported.
- ✅ **Review ideas:** forgotten cards (14/30/90 days), unconnected cards, and a random old idea to revisit.
- ✅ **Weekly review:** a guided walk through Inbox, overdue, due soon, forgotten, and unconnected cards, ending with what you finished.
- ✅ **What should I do now?:** a command that jumps to the most urgent unblocked card and names the next two.
- ✅ **Calendar export:** unfinished due dates as an `.ics` file (one-time copy, does not sync).
- ✅ **Argument balance:** in Review ideas, shows what supports and opposes each idea, weakest first.
- ✅ **Idea growth replay:** a slider that shows cards appearing in creation order; deleted cards are not replayed.

## 7. Layout tools

- ✅ **Arrange as a tree,** **radial mind map,** or **columns by status** (one undo step).
- ✅ **Separate overlapping cards;** locked cards stay put.
- ✅ **Group cards by tag:** one group per tag, filled with its cards.

## 8. Presenting

- ✅ **Presentation mode (`P`):** each group is a slide; arrow keys fly the camera from group to group.
- ✅ **Presentation 2.0:** reorder slides, speaker notes, and a timer.
- ✅ **Saved views:** name a camera position (up to 20 per workspace) and return to it from a dialog or the command palette.

## 9. Capturing ideas

- ✅ **Inbox capture:** drop a thought into an Inbox from the dashboard without opening a canvas.
- ✅ **Sort your Inbox** one idea at a time, with number keys.
- ✅ **Share into the app** from other apps on a phone, plus a "New idea" shortcut on the installed app.
- ✅ **Move cards to another workspace.**
- ⬜ **Open `.infinitespace.json` files** straight from the system (file handlers).
- ⬜ **Voice dictation:** left out on purpose, because browser speech recognition usually sends audio off the device.

## 10. Keeping your data safe

- ✅ **Automatic saving** with a visible status, a Retry button when the browser refuses, and a safe exit.
- ✅ **Export and import** a workspace as one `.infinitespace.json` file; a bad import leaves nothing behind.
- ✅ **Recovery copies:** download, restore, or delete copies kept when saved data could not be read.
- ✅ **Storage meter** with warnings near the limit and a request for persistent storage.
- ✅ **Two-tab protection:** a tab pauses saving when another tab saved first, and lets you choose.
- ✅ **Error screen** with Reload, Back to workspaces, and a local-only *Copy diagnostics*.
- ✅ **Damaged data is skipped, not trusted;** unused images are cleaned up after 24 hours.
- ✅ **Automatic backup to a folder** you choose (Chromium), with a download fallback and a reminder after 7 days.
- ✅ **Installable and offline** (PWA), with an update prompt that waits for you.
- ⬜ **Move export and import to a Web Worker** so a huge workspace never freezes the page.
- ⬜ **Enforce the CSP** (it reports only today) after a live preview shows no violations.

## 11. Exporting and sharing

- ✅ **Export the canvas as PNG or SVG** with no library.
- ✅ **Save as a read-only HTML page:** one offline file with pan, zoom, and a theme switch.
- ✅ **Export as a Markdown outline** (copy or download).
- ✅ **Print or save as PDF** from the overview, outline, and timeline panels.
- ✅ **Export as an HTML slide deck.**

## 12. Look, language, and access

- ✅ **Arabic and right-to-left interface:** the whole interface, mirrored layout, the Cairo font loaded only for Arabic.
- ✅ **Themes:** dark, light, follow the system, and high contrast.
- ✅ **Color palettes:** six palettes (Ember, Ocean, Forest, Lavender, Blossom, Graphite) that work with every mode; a picker next to the light/dark button, the *Data & backup* dialog and the command palette on phones; applied before first paint (phase 33).
- ✅ **Phone layout:** a single "+" button, one-row zoom bar, bars that avoid notches.
- ✅ **Motion and a decorative 3D backdrop** that switch off for reduced motion or weak devices.
- ✅ **Getting-started list** that ticks itself (add a card, connect, tag, group).
- ✅ **Accessibility:** axe-core checks in English and Arabic, labelled controls, never color alone.

## 13. Quality and tooling

- ✅ **Unit tests** (1,403 in 145 files), **browser flows** for every phase in real Chromium, and a coverage floor.
- ✅ **Size budgets and deploy checks** (`npm run size:check`, `deploy:check`) and a docs check (`npm run docs:check`).
- ✅ **Continuous integration** workflow (written; it has not run on GitHub yet).
- ✅ **Claude Code setup:** rules, skills, agents, and hooks for working on the project.
- ⬜ **Port the browser flows to `@playwright/test`,** and run them in Firefox and WebKit.
- ✅ **Fuzz tests** for the canvas reader and the import file reader (seeded, thousands of mutated files).
- ⬜ **Visual snapshots** of both themes.
- ⬜ **A pass with a real screen reader.**

## 14. Needs a decision first (not planned)

These need a server, accounts, or sending content off the device, which changes the privacy model.

- ⬜ **Cloud sync between devices** (accounts, conflicts, a security review).
- ⬜ **Link previews** through a serverless function (block private addresses; opt-in).
- ⬜ **Live collaboration** (shared cursors, a Share button).
- ⬜ **Web page embeds** inside a card, beyond YouTube.
- ⬜ **AI helpers,** such as summarizing a group (opt-in, since content would leave the device).

## Where each phase is documented

Phases 7 to 17 are described in [docs/FEATURES.md](docs/FEATURES.md); later phases have their own file:
[18](docs/FEATURES-PHASE-18.md) (new cards and tools), [19](docs/FEATURES-PHASE-19.md) (planning),
[20](docs/FEATURES-PHASE-20.md) (dates and dependencies), [21](docs/FEATURES-PHASE-21.md) (Arabic and image export),
[22](docs/FEATURES-PHASE-22.md) (linking ideas and safer data), [23](docs/FEATURES-PHASE-23.md) (connecting ideas and the weekly habit), [30](docs/FEATURES-PHASE-30.md) (canvas tools and presentations), [31](docs/FEATURES-PHASE-31.md) (collapsing groups, saved views, backlinks from other workspaces), [32](docs/FEATURES-PHASE-32.md) (link lines, card graph, find highlights, connection ends), and [33](docs/FEATURES-PHASE-33.md) (theme color palettes).
