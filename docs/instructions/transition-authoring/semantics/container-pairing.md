# Pairing a container as a Morph

These rules come from the playground fixture `apps/web/app/[lang]/playground/_components/CardShell/CardShell.tsx` and the source comments it quotes. No browser validation was performed for this document.

## A container and an element are different claims

A shared element claims that two things are the same thing at two sizes. A poster or a name on both screens qualifies. A list row and the page it opens do not: they are a container and its destination.

Pair the container box only under a container-transform preset such as `zoom`. Under that preset, the whole card moves and becomes the page. Under any other preset, render the container as a plain box and let only the paired elements inside it travel.

If a box has no partner on the other screen, render an ordinary element instead of a Morph.

## Symptom of pairing the container under another preset

Pairing the container asks flemo to carry one layout into the other. Every intermediate frame then shows a stretched hybrid of both layouts. If you see this, check whether the container is paired under a preset that is not a container transform.

## Nested elements inside a paired container

When the container pairs, pair its artwork as a nested Morph too. This is required, not optional. A nested Morph rides its container's clock; if the two move on independent curves, the card tears apart during the transition. See `morph/attachMorph.ts` and [geometry and composition](../../../architecture/motion-engine/morph-runtime/geometry-and-composition.md).

## Clip the growing container

flemo animates the layout box and lets the subtree lay out at every intermediate size. The destination's contents therefore appear at their final size from the first frame, inside a box that is still small. Give the paired container `overflow: hidden`. Unclipped, the contents spill across surrounding layout. Clipped, the card reveals its contents as it grows.
