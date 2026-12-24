# Unpaired lines in a returning container Morph

Source: the `act-row-late` block in `apps/web/app/global.css` (Tonight bench, list pop). This is a source comment observation. No new browser validation was performed for this document.

## Symptom

On a pop, a list row returns as a container Morph. Its unpaired lines, such as a venue line and a price, appear at full strength the instant the pop begins.

## Cause

The ghost of a container Morph paints no surface of its own. It carries only the content that has no counterpart. Wherever the ghost is empty, the arriving row shows through from the transition's first frame.

## Why a Part does not fit

A detail screen can solve the same problem with a card-body Part. A Part runs per screen status, though. In a list, it would also blank the rows that are not moving.

## Correction

Scope the delay with a selector that matches only the row staged in the morph layer and never the ghost's own copies:

```css
[data-flemo-morph-layer] .act-row-late:not([data-flemo-morph-ghost] *) {
  opacity: 0;
  animation: act-row-late-in 0.24s cubic-bezier(0, 0, 0.2, 1) 0.26s forwards;
}
```

Exclude the ghost's copies. On a push they are the departing row's lines, which must stay visible and leave with the ghost.

The timing is literal and authored against the 0.5s screen transitions this case runs under. The lines arrive in the last half of the transition. If the screen transition duration changes, revisit these values.
