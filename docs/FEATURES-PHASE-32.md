# Phase 32: seeing links, a card graph, find highlights, connection ends

Four frontend improvements for the promise at the heart of the app: ideas linked together, visibly. No saved data changes, so the storage version stays as it is and older canvases open unchanged.

## Link lines on the canvas

- A `[[Card name]]` inside a card used to appear only as a chip. The *Show link lines* button in the zoom bar (and the same command in the palette) now draws a faint dotted line with a small arrow from the card that holds the link to the card it names.
- The lines are **derived from the text when drawn**. They are not connections: they cannot be selected, moved, or deleted, they do not enter the undo history, and they are not exported. Edit the text and the line follows; remove the link and the line goes.
- A pair that already has a real connection gets no second line. Two cards that name each other get one line each way. Groups are skipped (they have no handles). At most 1,500 lines are drawn.
- The choice is a global preference (`showLinkEdges`), **off by default** so existing canvases look the same until you turn it on. It follows tag filters and collapsed groups like connections do.
- On a phone the button is hidden to keep the zoom bar on one row; use the command palette.

## Card graph in the Idea map

- *Idea map* has two tabs: *Workspaces* (as before) and *Cards*. Cards shows every card that has at least one connection or `[[link]]`, across all workspaces, as a force-directed graph. A checkbox adds the cards with no lines (up to 300 cards in total; the most connected stay).
- A solid line is a real connection and a dotted line is a `[[link]]`, so the difference is not carried by colour. Cards are coloured by workspace; the key below the graph names every colour, and each card's label for screen readers includes its workspace.
- Drag to move the view, scroll or use the buttons to zoom, hover or focus a card to highlight its neighbours, click or press Enter to open the card (`?card=` link). Labels show for every card on small graphs, and for the most connected ones (or on zoom) on larger graphs.
- The text list *Most connected cards* under the graph is the complete alternative for anyone who cannot use the drawing.
- The layout is computed from the saved canvases when the dialog opens and is deterministic: the same canvases give the same picture. Nothing is stored.

## Find rings every match

- While the find bar is open, every matching card gets a dashed outline (the current match is still selected with the solid ring). Closing the bar removes the outlines. The marks are display-only, like tag dimming.

## Move a connection's ends from lists

- Selecting a connection shows *From card* and *To card* lists in its panel. Picking another card moves that end, with the same rules as dragging (no duplicates, no card to itself; the reason appears as a message and the list snaps back). One undo step per move.

## Also fixed

- *Arrows* and *Delete connection* in the connection panel were plain English text even in Arabic; they now go through `t()`.

## Not part of this phase

- Pinch to zoom in the card graph (buttons and the wheel work), a graph of more than 300 cards, and level-of-detail rendering for very large canvases (needs measuring on real devices first).
