# Planning tools added in Phase 19

Continues [FEATURES.md](FEATURES.md). Back to the [README](../README.md).

Phase 19 turns the canvas from a place to think into a place to plan. Everything here is computed from data the app
already saves, so nothing was added to the saved format (`schemaVersion` stays 2) and older canvases open unchanged.

| Overview and group progress |
| --- |
| ![Project overview panel next to a canvas](screenshots/overview.png) |
| ![A group header with a progress bar](screenshots/group-progress.png) |

## Group progress

Every group header shows a small bar and a percentage once its cards are tracked. A card is **tracked** when it has a
status (in progress or done) or is a checklist with items. Notes with no status are free ideas and are not counted,
otherwise a brainstorm group would sit at 0% forever.

- A done card counts as 1, an in-progress card as 0, and a checklist as the share of its items that are ticked (or 1 when
  its status is done).
- Hover the bar for the exact count (\"2 of 3 tracked cards done\"); screen readers get the same sentence.
- The numbers update as you tick items or change a status, and moving cards in or out of the frame changes them.

## Project overview

Open it from the command palette (*Show project overview*). It opens in the same place as the outline, so the two take
turns; `Esc` closes it.

- **Overall progress** and a split of done, in progress, and no status.
- **Counts** of cards, connections, locked cards, groups, and checklist items.
- **Progress per group**; click a row to jump to the group.
- **Cards with no connections** (shown once the canvas has at least one connection). One click selects them and zooms to
  them, so you can connect or tidy them.
- **Top tags**; click a tag to filter the canvas by it.

## Paste an outline as a tree

Paste an indented list (with `-`, `*`, `+`, `1.`, or Markdown headings) and the app creates one card per item, joined from
parent to child and laid out left to right, in one undo step. A line such as `- [x] Ship` becomes a card marked done.

It only acts on real hierarchies, so ordinary pastes keep working as before:

- at least three items and at least one nested item, and most lines must be list items or headings (so pasted code is
  never turned into cards);
- a flat list, plain paragraphs, and a single address still use the older rules (a card per paragraph, a link card);
- up to 60 cards per paste and 6 levels deep; deeper items become children of the level above, and a line without a
  bullet is joined to the item before it.

## Export the canvas as an outline

Two palette commands: *Copy the canvas as a Markdown outline* and *Download the canvas as a Markdown outline (.md)*.

- The title is the workspace name; each group becomes a section, and loose cards go under *Ungrouped*.
- Nesting follows the connections: a card nothing points to starts a branch. Each card appears once, so cycles and cards
  with two parents still produce a clean list.
- Done cards are `- [x]`, in-progress cards carry *(in progress)*, tags are written as `#tag`, links as Markdown links,
  and a checklist lists its items.

## Layouts

With two or more cards selected the selection toolbar adds two buttons (also in the palette):

- **Radial mind map.** The root sits in the middle, its children on rings around it, each branch taking a share of the
  circle in proportion to its leaves. Rings widen so neighbors never overlap. The center of your selection stays where it
  was. Several roots are drawn side by side.
- **Separate overlapping cards.** Pushes stacked cards apart along the axis that needs the least movement. Locked cards do not
  move. From the palette it works on the selection, or on every card when nothing is selected.

Both are one undo step, like the tree and column layouts.
