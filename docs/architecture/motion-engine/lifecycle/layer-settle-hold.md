# Layer settle hold

`packages/core/src/core/engine/layerSettleHold.ts` pins the compiled rules' `will-change` and `contain` inline during a transition. Without the pin, the COMPLETED flip would stop matching those rules and demote and repaint the layer on the convergence frames.

- `holdScopeLayer(element, transition, containment?, owner?)` adds or updates an owner's stake.
- `releaseScopeLayerAfterSettle(element, owner?)` drops the stake. When the last owner releases, the layer is demoted after `LAYER_SETTLE_MS`.

The contracts below are asserted in `packages/core/src/core/engine/__tests__/layerSettleHold.test.ts` (not executed for this assessment).

## Settle clock

- Promotion and containment are released together when the settle clock ends.
- If the clock ends while a transition window is open, the demotion waits. When the window closes, a full `LAYER_SETTLE_MS` runs again before the demotion.
- A new hold that animates something cancels a pending demotion, including one waiting for the window to close.
- A second release by the same owner neither restarts the clock nor adds a timer.
- Releasing an element that was never held does nothing.

## Multiple owners

Stakes are counted per owner. Each engine instance needs its own owner symbol: the test comment records that shared tokens once let the first of two nested Routers to finish demote a bar the other was still moving.

- The applied `will-change` is the union of the owners' animated properties. Containment applies if any owner asks for it.
- When one owner releases while others remain, the union is recomputed at once and no demotion is scheduled.
- A release by an owner that never held the element does not affect the others.

## Holds that animate nothing

- From the sole owner, the hold restores the element immediately, even inside the settle window. The next transition must not inherit the previous variant's layer or containment.
- From one of several owners, it removes only that owner's stake.
- From an owner that never held the element, or whose earlier window ended when another owner promoted the element again, it does nothing. It must not cancel the current owner's timer.

## Containment

A push pins `contain: layout`. A pop pins none, because its compiled rules omit it. A pop that starts inside a push's settle window keeps the promotion but removes the containment.

## Consumer values

Inline values authored by the consumer survive the hold and are restored at demotion:

- `will-change: filter` is combined with flemo's properties.
- `contain: paint` becomes `layout paint`.
- `contain: strict` is kept unchanged because it already implies layout containment.

## Engine wiring

The stamp survives the transitional pass's disposer, because it must outlive the COMPLETED commit. The active and passive screens, the decorator, and riding bars all follow the deferred demotion. The decorator uses its own property list, and a riding bar uses the screen's. Nonriding bars and Parts are never stamped; see [participants and spans](participants-and-spans.md).

## Testing

The suite fakes only `setTimeout` and `clearTimeout`, so the landing's animation frames do not run and the transition window stays open after COMPLETED. The engine tests call `resetTransitionWindowForTests()` before advancing the settle clock.

See [completion](completion.md) for the landing sequence.
