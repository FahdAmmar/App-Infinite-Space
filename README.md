# InfiniteSpace

A visual thinking and planning workspace on an infinite canvas. Create named workspaces, organize ideas with sticky notes, text cards, images, link cards, and groups, connect them with curved, labelled arrows, and return to everything exactly as you left it. Your work is saved automatically in the browser.

## Built with

![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Zustand](https://img.shields.io/badge/Zustand-5-433E38?style=for-the-badge)
![React Flow](https://img.shields.io/badge/React_Flow-12-FF0072?style=for-the-badge)
![React Router](https://img.shields.io/badge/React_Router-7-CA4245?style=for-the-badge&logo=reactrouter&logoColor=white)
![GSAP](https://img.shields.io/badge/GSAP-3-88CE02?style=for-the-badge&logo=greensock&logoColor=black)
![Three.js](https://img.shields.io/badge/Three.js-0.186-000000?style=for-the-badge&logo=threedotjs&logoColor=white)
![Lucide](https://img.shields.io/badge/Lucide-icons-F56565?style=for-the-badge&logo=lucide&logoColor=white)
![Cairo](https://img.shields.io/badge/Cairo-Arabic_font-2F4858?style=for-the-badge)
![Vitest](https://img.shields.io/badge/Vitest-5-6E9F18?style=for-the-badge&logo=vitest&logoColor=white)
![ESLint](https://img.shields.io/badge/ESLint-10-4B32C3?style=for-the-badge&logo=eslint&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-E2E-2EAD33?style=for-the-badge)
![Node.js](https://img.shields.io/badge/Node.js-20.19%2B-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)

## Screenshots

Captured from the running production build. Every workspace, card, and connection shown was created through the UI. The two pictures on the canvas are generated gradients, not photographs.

| Dashboard (dark) | Dashboard (light) |
| --- | --- |
| ![Dashboard in dark mode](docs/screenshots/dashboard-dark.png) | ![Dashboard in light mode](docs/screenshots/dashboard-light.png) |

| Canvas (dark) | Canvas (light) |
| --- | --- |
| ![Canvas in dark mode](docs/screenshots/editor-dark.png) | ![Canvas in light mode](docs/screenshots/editor-light.png) |

| Image properties | Connection properties |
| --- | --- |
| ![Properties panel for an image card](docs/screenshots/properties-image.png) | ![Properties panel for a connection](docs/screenshots/properties-connection.png) |

| A failed save: the work stays on screen and Retry is offered | Keyboard focus: Tab reaches cards and shows a ring |
| --- | --- |
| ![Top bar showing Not saved with a Retry button](docs/screenshots/save-error.png) | ![A card with a visible keyboard focus ring](docs/screenshots/keyboard-focus.png) |

| Tablet dashboard (768 px) | Tablet editor (768 px) |
| --- | --- |
| ![Dashboard on a tablet](docs/screenshots/dashboard-tablet.png) | ![Editor on a tablet, properties panel collapsed](docs/screenshots/editor-tablet.png) |

| Right-click menu | Outline and focus on a branch | Read-only HTML page |
| --- | --- | --- |
| ![Right-click menu on a card](docs/screenshots/context-menu.png) | ![Outline panel and the focus badge](docs/screenshots/outline.png) | ![A workspace opened from its read-only HTML file](docs/screenshots/viewer-page.png) |

| Create workspace | Canvas on a phone | Dashboard on a phone |
| --- | --- | --- |
| ![Create workspace dialog](docs/screenshots/create-dialog.png) | ![Canvas on a phone](docs/screenshots/editor-mobile.png) | ![Dashboard on a phone](docs/screenshots/dashboard-mobile.png) |

### Phase 22

| Idea links and "Mentioned in" | Tag manager | Review ideas |
| --- | --- | --- |
| ![A text card with three kinds of idea-link chips and the Mentioned in list](docs/screenshots/idea-links.png) | ![The tag manager dialog](docs/screenshots/tag-manager.png) | ![The review panel](docs/screenshots/review.png) |

| Sort your Inbox | Trash | Snapshots |
| --- | --- | --- |
| ![The Inbox sorting dialog](docs/screenshots/inbox-sort.png) | ![The Trash section of the Data window](docs/screenshots/trash.png) | ![The Snapshots window of a workspace](docs/screenshots/snapshots.png) |

| Arabic editor (panels mirrored) |
| --- |
| ![The editor in Arabic with the tool rail on the right](docs/screenshots/editor-arabic.png) |

## About the project

### What it is

InfiniteSpace is a frontend-only, local-first web app. A dashboard lists your workspaces; opening one shows a full-screen canvas you can pan and zoom without limits. There is no backend, no account, and no network request from the app's own code: workspace metadata lives in `localStorage`, and canvases and images live in IndexedDB. The look follows dark whiteboard tools: floating pill-shaped bars, a left tool rail, a bottom creation dock, and a properties panel, in dark and light themes.

### Key features

- **Dashboard:** create, rename, recolor, duplicate, and delete workspaces; search and sort; a live preview and item count on every card.
- **Canvas:** pan, zoom, fit all, zoom to selection, optional minimap; sticky notes (eight colors), text cards with light Markdown, image cards (card, sticker, or cover look), link cards, checklists, shapes, YouTube video cards (nothing loads until you press play), a status ring and locking on cards, tags, and dashed group frames that carry their cards.
- **Connections:** curved, straight, or stepped lines; solid, dashed, or dotted; arrows at either end; gradient or solid colors; optional labels.
- **Images:** add from the dock, drag files in, or paste; PNG, JPEG, WebP, GIF, and AVIF with size and pixel limits; resizing never distorts a picture. Large pictures are scaled down and stored as WebP to save space (animated ones are left alone, and the command palette can turn this off).
- **Arranging:** copy, cut, and paste cards (also between workspaces), reattach a connection by dragging its end, align and distribute a selection, arrange it as a tree or in columns by status, see where a card goes and comes from, change layers, snap to the grid, and find cards by text or tag.
- **Plan:** every group header shows its progress (from the cards' status and checklists); a project overview (command palette) shows overall progress, the status split, progress per group, cards with no connections, and top tags; pasting an indented list builds a tree of connected cards; the canvas can be copied or downloaded as a Markdown outline; a radial mind-map layout and a *separate overlapping cards* tool join the tree and column layouts.
- **Schedule and depend:** cards take a due date (the badge says *Overdue* in words, never by color alone) and a timeline shows them by week; a group can be a smart column that sets the status of every card dropped into it; a connection can mean *Blocks*, so dependent cards show *Blocked* and the palette can highlight the critical path.
- **Present:** press `P` to present: every group becomes a slide and the camera flies from one to the next. Slides can be reordered, carry speaker notes (`S`), and show a stopwatch; the deck can be downloaded as one HTML file. Every new workspace starts as an empty canvas, so you decide what goes on it.
- **Fast creation:** drag a connection dot onto empty canvas to create a new connected card; paste a web address or text to turn it into link and note cards; press `Ctrl/⌘+K` for a command palette (every action, plus jumping to another workspace); click a tag on a card to fade every card without it.
- **Navigate and share:** a right-click menu (long-press on touch), a focus mode that fades everything unrelated to the selected card (`F`), an outline list of groups and cards (`O`), group titles that stay readable when zoomed far out, links that open a workspace at a card, a search box on the dashboard that finds cards inside all workspaces, personal snippets to reuse selections, and a one-file read-only HTML copy of a workspace that opens offline.
- **Arabic and right-to-left (Phase 21):** switch the whole interface to Arabic (button in the top bar; the page reloads once). The layout mirrors with logical CSS, Arabic text uses the Cairo font, and the dictionary and font load only for Arabic, so English users download nothing extra. About 810 strings are translated; anything missing falls back to English.
- **Capture and organize ideas (Phase 21):** a *Capture an idea* field on the dashboard drops a thought into an *Inbox* workspace without opening a canvas; `Alt+Enter` adds a connected child card (and `Alt+Shift+Enter` a sibling) even while you type; workspaces can be pinned to the top of the dashboard.
- **Export as an image (Phase 21):** download the whole canvas as an SVG or a 2x PNG from the command palette. It is drawn by the app itself (no library, no network), and the SVG escapes everything you typed.
- **Link ideas (Phase 22):** write `[[Card title]]` (or `[[Workspace/Card title]]`) in a card to link to it, see what links to a card, and manage every tag in one window. *Review ideas* surfaces forgotten and unconnected cards.
- **Capture and keep safe (Phase 22):** move cards to another workspace, sort the Inbox one idea at a time, share text from other apps into the Inbox, and recover with a 30-day Trash and restore-point snapshots.
- **Connect ideas (Phase 23):** a card's panel suggests *related ideas* (local word and tag matching, with Arabic normalization) you can connect or `[[link]]` in one click; hovering a `[[link]]` previews its card; the dashboard *Idea map* draws the links between workspaces; *Group cards by tag* builds one group per tag. Type dates in words (`friday`, `in 2 weeks`, `بعد أسبوعين`) in the palette, the due-date field, or an Inbox idea; search with filters like `status:doing due:<7d` and save the query; `Alt+Left/Right` goes back and forward between jumps. A guided *Weekly review* and *Print or save as PDF* on the overview, outline, and timeline complete it.
- **Comfort:** dark, light, follow-the-system and high-contrast themes, with six color palettes to choose from; a getting-started list on a new canvas; a command palette button for touch screens.
- **Safe saving:** automatic saving with a visible status, a retry when storage refuses a write, restore of the exact view after a reload, and undo/redo (up to 100 steps) with a named history list you can jump through.
- **Resilient data:** everything read from storage is validated; damaged items are skipped, and unreadable canvases are backed up before anything is overwritten.
- **Data safety:** export a workspace to a file and import it back, restore or download recovery copies, see how full browser storage is, and get a warning (with a choice of version) when two tabs edit the same workspace. A rendering error shows a recovery page instead of a blank screen.
- **Accessibility and comfort:** keyboard operation, skip link, labelled controls, reduced-motion support, 44 px touch targets, layouts checked from 390 px to 1440 px.
- **Scale:** workspaces hold up to 5,000 items and 10,000 connections; only visible cards are rendered.
- **Offline and backup:** installable, works offline after the first visit (a service worker), asks before applying an update; a backup reminder, and backups to a folder you choose (Chromium) or as downloaded files.
- **Polish:** restrained motion (Web Animations on the dashboard, GSAP in the editor), a Magic UI-style card spotlight, and an optional Three.js dashboard backdrop that can be turned off.

### Getting started

Prerequisites: Node.js `^20.19.0` or `>=22.12.0`, and npm. No environment variables are needed.

```bash
npm install
npm run dev        # http://localhost:5173
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Type-check (`tsc -b`), then build to `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run typecheck` | TypeScript project check |
| `npm run lint` | ESLint |
| `npm test` | Run the unit tests once (`npm run test` is the same command) |
| `npm run test:watch` | Run the unit tests in watch mode |
| `npm run test:coverage` | Run the unit tests and enforce a coverage floor on the files they import (statements 87%, branches 83%, functions 84%, lines 88%) |
| `npm run csp:preview` | Serve `dist/` with the Content-Security-Policy from `vercel.json` **enforced**, to look for violations before enabling it |
| `npm run docs:check` | Check Markdown line limits, links, and the README structure |
| `npm run deploy:check` | After a build: check `vercel.json` and `dist/` for a Vercel deployment |

Browser flows are Python Playwright scripts in `e2e/`; see [docs/TESTING.md](docs/TESTING.md) for how to run them. The build is a static single-page app: configure the host to serve `index.html` for unknown paths so `/w/<id>` survives a refresh.

### Project structure

```
src/
  app/                 Router and app shell
  components/          Shared UI primitives and layout visuals
  features/
    workspaces/        Dashboard, workspace forms, search and sort, background effect
    canvas/            Editor: nodes, edges, properties panel, persistence, uploads
  stores/              Zustand stores (workspaces, UI preferences, one canvas store per editor)
  services/persistence/  Storage adapters (localStorage metadata, IndexedDB canvases and images)
  services/transfer/   Workspace export and import, recovery copies
  i18n/                Translation (`t()`), the Arabic dictionary and font, language switch
  hooks/  lib/  styles/
e2e/                   Playwright flows (Python)
docs/                  Detailed documentation and screenshots
.claude/  CLAUDE.md    Claude Code setup
```

### Documentation

| Document | Contents |
| --- | --- |
| [docs/FEATURES.md](docs/FEATURES.md) | Visual direction, implementation status by phase, everything that works today, keyboard shortcuts |
| [docs/FEATURES-PHASE-18.md](docs/FEATURES-PHASE-18.md) | Status ring, locking, checklists, shapes, Markdown, YouTube cards, links panel, tree and column layouts |
| [docs/FEATURES-PHASE-19.md](docs/FEATURES-PHASE-19.md) | Group progress, project overview, outline paste and export, radial layout, separating overlaps |
| [docs/FEATURES-PHASE-20.md](docs/FEATURES-PHASE-20.md) | Due dates, timeline, smart columns, blocks connections, critical path |
| [docs/FEATURES-PHASE-21.md](docs/FEATURES-PHASE-21.md) | Arabic interface, image export, inbox capture, keyboard mind-map keys, pinning |
| [docs/FEATURES-PHASE-22.md](docs/FEATURES-PHASE-22.md) | Idea links, tag manager, move and Inbox sorting, share target, review, Trash, snapshots |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Technology and version decisions, code layout, key design decisions, deployment |
| [docs/SECURITY.md](docs/SECURITY.md) | How links, images, text, and stored data are handled |
| [docs/TESTING.md](docs/TESTING.md) | Unit tests, browser flows, the Definition of Done evidence, load test, what was not verified |
| [docs/LIMITATIONS.md](docs/LIMITATIONS.md) | Known limitations |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Deploying to Vercel, headers, and the first-deployment checklist |
| [features.md](features.md) | Roadmap for phases 7 to 16, with a ✅ on every implemented feature |
| [docs/CLAUDE-CODE.md](docs/CLAUDE-CODE.md) | The Claude Code setup: rules, agents, hooks, and the `/verify`, `/review`, `/new-feature`, `/fix-issue` workflows |

### Status

The six build phases are complete (dashboard, canvas, relationships, saving and history, polish and accessibility, final verification). Phase 7 (data safety), most of Phase 8 (copy and paste, reattaching connections, align, distribute, snap, find, layers), the five quick wins of Phase 11, presentation mode (Phase 12), the UX fixes of Phase 15, and most of Phase 16 (right-click menu, focus branch, deep links, outline, semantic zoom, read-only HTML page, search in all workspaces, snippets) are implemented. 816 unit tests and the browser flows in headless Chromium cover them (see [docs/TESTING.md](docs/TESTING.md) for each flow's checks). Reading the code and running the app at phone size also corrected an earlier claim: the minimap was already hidden on phones; the real problem was a two-row zoom toolbar. Shape cards and snapshots from Phase 16 are not built. The deployment to Vercel has not been tried, and only Chromium was used. Data stays in one browser profile, so export a workspace to keep a copy. Phase 18 added cards and tools inspired by Kinopio, Scrintal, and Miro (status ring, locking, checklists, shapes, Markdown, video cards, links panel, tree and column layouts); PNG/SVG and slide-deck export are not done yet. Phase 19 turns the canvas into a planning tool (group progress, project overview, outline paste and export, radial layout, separating overlaps) without changing the saved format. Phase 20 adds due dates, a timeline, smart columns, and dependencies, and moves saved canvases and export files to version 3 (older data still opens). Phase 21 adds the Arabic interface, image export, Inbox capture, keyboard mind-map keys, pinned workspaces, and test tooling (coverage floor, automated accessibility checks). The trash, snapshots, and links between workspaces are not done yet. Phase 31 adds collapsing groups, saved views, and backlinks from other workspaces, and moves saved canvases and export files to version 4 (older data still opens; see [docs/FEATURES-PHASE-31.md](docs/FEATURES-PHASE-31.md)).

## Future additions

Not implemented yet, by priority. The full roadmap with status marks is in [features.md](features.md).

**1. Structure (needs a design first)**

- Nesting groups inside groups (it changes membership, slide order, and progress roll-ups, so it needs a design first), and drill-down into a card's own canvas.
- Restoring a snapshot from inside the editor.

**2. Arabic follow-ups**

- A native-speaker proofreading pass over the Arabic dictionary (about 930 entries; the translations were written by an AI assistant).

**3. Quality and tooling**

- Confirm the CI workflow (`.github/workflows/ci.yml`) on GitHub; it is written but has not run yet.
- Enforce the Content-Security-Policy after one Vercel preview shows no violations (`npm run csp:preview` found none locally).
- Port the Playwright flows to `@playwright/test`, run them in Firefox and WebKit, and do a pass with a real screen reader.

**4. Look and share**

- A background and card style per workspace, and the installed app's share target feeding the Inbox.

**5. Later ideas**

- Phase 20 follow-ups (dragging a card on the timeline to change its date), undo history that survives a reload, and opt-in link previews (they need network requests).
