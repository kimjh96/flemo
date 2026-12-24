# Participant collection

`packages/core/src/core/engine/transitionParticipants.ts` decides which elements and animations belong to a transition. DOM structure alone cannot answer this: each screen has its own wrapper, a root Router renders no container, and two independent Routers may share a parent. The scoping rules are therefore explicit.

The contracts below are asserted in `packages/core/src/core/engine/__tests__/transitionParticipants.test.ts` (not executed for this assessment). The suite runs on DOM fixtures and fabricated animations, so it does not establish real browser behavior.

## Parts of one screen

`collectScreenParts(scope)` returns the Parts that belong to the scope's screen:

- It searches the scope's parent container, so it finds Parts mounted in a bar beside the scope. If the scope has no parent, it searches the scope itself.
- It excludes Parts inside a nested screen. Those belong to that screen's engine.
- It also finds a Part staged out into the part layer when the Part's `PART_HOME_ATTR` names this screen's ID. A staged Part from another screen is excluded.

The source comment says that losing a staged Part would be a defect for every caller: the layer pin, the settle release, and the COMPLETED inline clear.

`collectVariantParts(scope, variant)` returns only the Parts whose status and active flag both match the variant, such as `PUSHING-true`.

## Parts of the whole transition

`collectTransitionParts(scope, status)` scopes by the `ROUTER_ATTR` marker, not by DOM ancestry:

- A Part under a different Router's marker is excluded, even when both Routers share a container.
- If the Part has no marker, or neither side has one, the Part is included.

The inclusive fallback is deliberate. The source comment explains that waiting too long is only a delay, while missing a participant truncates its motion.

## Outer Parts

- `collectUnheldOuterParts(scope, status)` returns the transition's Parts that no held element contains.
- `collectStampedOuterParts(scope)` returns outer Parts that carry the hold attribute themselves.

See [outer Part holds](outer-part-holds.md) for how the engine uses them.

## Choreography span

`statusChoreographySpanMs(scope, transition, status)` returns the longest motion among both screen variants and the transition's Parts, in milliseconds. In the suite, a 1.2 s Part beside 0.3 s and 0.5 s screen variants gives 1200.

A Part's `enter` state plays when its screen moves into the background, for example `PUSHING-false`.

The span is 0 when nothing animates. A Part whose definition is not registered does not raise it.

## Animations to wait for

`collectTransitionAnimations(scope, status, elements, animations)` returns the animations that a landing may wait for. It reads the passive screen, the transition's Parts, the extra elements passed in (such as a decorator), and the extra animations passed in (such as a morph camera).

- An animation with an infinite end time, or with no effect, is dropped.
- Null elements and elements without `getAnimations` are skipped.
- A passive screen under another Router's marker is excluded.
- A passive screen outside every Router marker is included. If the scope itself has no marker, every passive screen in that status is included.

See [participants and spans](participants-and-spans.md) for how the engine uses these results and [completion](completion.md) for the landing sequence.
