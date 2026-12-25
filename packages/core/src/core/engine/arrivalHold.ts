// Running commit hold: no visible content change while a screen is in
// motion.
//
// A cold navigation routinely carries async data commits — Suspense
// boundaries resolving 200-500ms after the tap, refetches re-rendering a
// just-unfrozen pop destination — which land MID-TRANSITION while the screen is
// still decelerating. Measured on device-emulated Chrome: zero dropped
// frames, zero layout shifts, yet the mid-transition content changes read
// unmistakably as stutter. The library owns the fix the same way it owns
// every pipeline collision: relocate the visible event into a window where
// it cannot collide with motion. Three mutation classes are held:
//
// - SWAPS (childList remove+insert on one parent in one batch): departing
//   nodes are parked back in their spot (React has already disowned them, so
//   re-inserting is safe and the release removes them); arriving nodes are
//   held invisible by the compiled `[data-flemo-held-arrival]` rule. What
//   counts as a swap is deliberately narrow — a removal-only mutation (a
//   closing overlay, a dismissed sheet) is a semantic disappearance and
//   reflects live; resurrecting those paints ghost UI over the moving screen.
// - ADDITIONS: always safe to hold invisible.
//   A MOVE is neither: the DOM reports it as a removal plus an addition of the
//   same node, and it reflects live. Holding the old order instead would put
//   nodes where React does not expect them, and React inserts relative to the
//   nodes it knows, so the order it asked for could not be recovered.
// - IN-PLACE WRITES (characterData / attributes on existing nodes): reverted
//   to their on-glass value inside the observer microtask — before paint, so
//   the write never presents — and replayed at release. React never reads
//   the DOM back for reconciliation, so the revert is invisible to it and
//   the release converges on what React last wrote. The one thing the revert
//   does change is the BASE of the next write, see `giveBack`.
//
// The release — at COMPLETED, or the instant the transition is interrupted —
// reflects everything in ONE commit: the same events, the same content, just
// never during motion. This is the shipped "delayed-but-complete" contract
// (the transition gate for heavy mounts) extended from mount time to transition
// time.
//
// Exempt from the freeze, on purpose: the scope element itself, <Part>
// elements and MORPHS (flemo's own runtime writes live there), `data-flemo-*`
// attributes anywhere, and anything inside a held arrival (already
// invisible; freezing its construction would be wasted work).
//
// A morph is exempt from the ARRIVAL side too, and that one is not an
// optimisation: a shared element spends the transition staged in the morph layer
// and comes home the moment its travel ends, which looks exactly like content
// arriving mid-transition. Holding it would hide the element at the instant it
// lands and reveal it again at rest — the blink the hold exists to prevent,
// caused by the hold.

import { stampAsyncImageDecode } from "@core/engine/imageDecodeHygiene";
import { OFFLOADED_SRC_ATTR } from "@core/engine/imageDecodeOffloader";
import {
  attrSelector,
  HELD_ARRIVAL_ATTR,
  IMAGE_HOLD_ATTR,
  MORPH_ATTR,
  MORPH_SLOT_ATTR,
  PART_NAME_ATTR
} from "@dom/attributes";

export { HELD_ARRIVAL_ATTR } from "@dom/attributes";

interface TargetBatch {
  // Departure candidates in removal order (Element or Text).
  removed: Node[];
  // Consumer element arrivals of this batch, in insertion order; the first
  // one still in place anchors the parked departures to the swap's exact
  // position, immune to anchor drift across staggered commits.
  added: Element[];
}

// Per-key freeze state for in-place writes. `glass` is what stays presented
// for the whole transition; `latest` is what React believes and what the release
// replays; `pendingEcho` marks that our own revert's mutation record is still
// due, so a delivery showing the glass value again is our echo, not a
// consumer write. `givenBack` marks that `latest` is on the element again for
// the consumer to write on, until the next delivery reverts it.
interface FrozenValue {
  glass: string | null;
  latest: string | null;
  pendingEcho: boolean;
  givenBack: boolean;
}

const HELD_ARRIVAL_SELECTOR = attrSelector(HELD_ARRIVAL_ATTR);

// Everything flemo's own runtime owns the visibility of. Selected with
// `closest`, so a subtree of one of them is covered too.
const EXEMPT_SELECTOR = [
  attrSelector(PART_NAME_ATTR),
  attrSelector(MORPH_ATTR),
  // The morph's placeholder is written by the runtime too: it is given the
  // element's size for the transition and handed back its own at the landing.
  attrSelector(MORPH_SLOT_ATTR),
  HELD_ARRIVAL_SELECTOR,
  attrSelector(OFFLOADED_SRC_ATTR)
].join(", ");

// The hold's own attribute write. Through the prototype, because a frozen
// element carries the hold's `removeAttribute` (see `giveBack`).
const writeAttribute = (element: Element, name: string, value: string | null) => {
  if (value === null) Element.prototype.removeAttribute.call(element, name);
  else element.setAttribute(name, value);
};

export default function createArrivalHold(scope: HTMLElement): () => void {
  if (typeof MutationObserver === "undefined") return () => {};

  const heldArrivals = new Set<Element>();
  const parkedDepartures = new Set<Node>();
  // Nodes this module re-inserted itself: their childList records must not be
  // re-processed as consumer arrivals when the observer delivers them.
  const selfInserted = new Set<Node>();
  const textFreeze = new Map<Node, FrozenValue>();
  const attrFreeze = new Map<Element, Map<string, FrozenValue>>();

  // flemo's own write surfaces, and subtrees that are invisible anyway. The
  // image decode offloader's owned elements (carrying its authored-source
  // stamp) are its write surface too: it swaps/hides them at INSERTION time,
  // which lands after this observer arms on an entering screen — freezing
  // those writes reverted the swap and let the raw original paint mid-transition.
  // The offloader governs their mid-transition visibility itself.
  const exemptFromFreeze = (node: Node): boolean => {
    const element = node instanceof Element ? node : node.parentElement;
    if (!element) return true;
    if (element === scope) return true;
    return element.closest(EXEMPT_SELECTOR) !== null;
  };

  // Two consumer writes depend on what the attribute holds when they run: a
  // `style` property write edits the declarations already there, and removing
  // something that is already absent changes nothing and queues NO record. On
  // the reverted glass both go wrong. React hides suspended content with
  // `display: none !important` and reveals it by clearing `display`; with the
  // hide reverted, that clear is a no-op the observer never hears of, and the
  // release would replay a hide React has undone (#578). `disabled` added and
  // removed mid-transition is the same loss.
  //
  // So the consumer gets its own value back at the moment it reaches for the
  // attribute, and writes on that. Putting it back queues a record, so the
  // observer decides on the outcome in the same microtask checkpoint, before
  // paint: the glass never shows it.
  const giveBack = (element: Element, name: string) => {
    const freeze = attrFreeze.get(element)?.get(name);
    if (!freeze || freeze.givenBack || freeze.latest === freeze.glass) return;
    freeze.givenBack = true;
    // The delivery now due carries the consumer's outcome, not just our echo.
    freeze.pendingEcho = false;
    writeAttribute(element, name, freeze.latest);
  };

  // Shadows the two entry points on this one element, for the hold's lifetime.
  const interceptWrites = (element: Element) => {
    const { style } = element as HTMLElement;
    Object.defineProperties(element, {
      style: {
        configurable: true,
        get: () => {
          giveBack(element, "style");
          return style;
        },
        // `element.style = "..."` forwards to cssText natively.
        set: (cssText: string) => {
          giveBack(element, "style");
          style.cssText = cssText;
        }
      },
      removeAttribute: {
        configurable: true,
        value: (name: string) => {
          // HTML attribute names are matched in lower case; React removes
          // some of them by their camelCase prop name.
          giveBack(element, element instanceof HTMLElement ? name.toLowerCase() : name);
          writeAttribute(element, name, null);
        }
      }
    });
  };

  const stopIntercepting = (element: Element) => {
    Reflect.deleteProperty(element, "style");
    Reflect.deleteProperty(element, "removeAttribute");
  };

  // One decision per key per delivery (grouped): with N raw records for a key
  // in one batch, only the FIRST carries the pre-delivery on-glass value and
  // only the LIVE value matters — per-record processing cannot tell our own
  // revert echoes apart from consumer writes when they interleave.
  const freezeInPlace = (
    freeze: FrozenValue | undefined,
    firstOldValue: string | null,
    live: string | null,
    write: (value: string | null) => void
  ): FrozenValue | null => {
    if (!freeze) {
      // Same-value write: glass is already right and nothing needs freezing.
      if (live === firstOldValue) return null;
      write(firstOldValue);
      return { glass: firstOldValue, latest: live, pendingEcho: true, givenBack: false };
    }
    freeze.givenBack = false;
    if (live === freeze.glass) {
      if (freeze.pendingEcho) {
        // Our revert's own record coming back around.
        freeze.pendingEcho = false;
      } else {
        // A consumer genuinely wrote the glass value: React converged on it.
        freeze.latest = live;
      }
      return freeze;
    }
    freeze.latest = live;
    write(freeze.glass);
    freeze.pendingEcho = true;
    return freeze;
  };

  const hold = (records: MutationRecord[]) => {
    const batches = new Map<Node, TargetBatch>();
    const batchOf = (target: Node) => {
      let batch = batches.get(target);
      if (!batch) batches.set(target, (batch = { removed: [], added: [] }));
      return batch;
    };
    const textFirst = new Map<Node, string | null>();
    const attrFirst = new Map<Element, Map<string, string | null>>();
    // Nodes taken from a spot where they were on glass. One that is added again
    // in this delivery only moved.
    const lifted = new Set<Node>();

    for (const record of records) {
      if (record.type === "characterData") {
        const node = record.target;
        if (!node.isConnected || exemptFromFreeze(node)) continue;
        if (!textFirst.has(node)) textFirst.set(node, record.oldValue);
        continue;
      }
      if (record.type === "attributes") {
        const element = record.target as Element;
        const name = record.attributeName!;
        // flemo's own runtime stamps (status, hold, this shield's marker)
        // must always flow.
        if (name.startsWith("data-flemo")) continue;
        // The image reveal hold hides via INLINE display on <img> — a `style`
        // mutation this freeze would otherwise revert mid-transition (undoing the
        // hold) and replay at rest AFTER the hold's own restore (the mutation
        // record for the restore is still in the observer queue when the
        // synchronous release replays), resurrecting `display:none` with no
        // owner — live-reproduced as ~100 orphaned blank avatars per
        // pop-with-arrival-hold. A held image's style channel belongs to the
        // image hold; leave it out of the freeze entirely.
        if (name === "style" && element.hasAttribute(IMAGE_HOLD_ATTR)) continue;
        if (!element.isConnected || exemptFromFreeze(element)) continue;
        let firsts = attrFirst.get(element);
        if (!firsts) attrFirst.set(element, (firsts = new Map()));
        if (!firsts.has(name)) firsts.set(name, record.oldValue);
        continue;
      }
      if (record.type !== "childList") continue;
      for (const removed of Array.from(record.removedNodes)) {
        // Someone took a parked node: it is theirs again, so it is neither
        // parked back nor removed at release.
        if (parkedDepartures.delete(removed)) {
          lifted.add(removed);
          continue;
        }
        // A held arrival replaced again before landing: it was never visible,
        // so it simply stops being tracked — nothing changes on glass.
        if (removed instanceof Element && heldArrivals.delete(removed)) {
          removed.removeAttribute(HELD_ARRIVAL_ATTR);
          continue;
        }
        // Inside a held arrival nothing was on glass to begin with.
        if ((record.target as Element).closest(HELD_ARRIVAL_SELECTOR)) continue;
        if (removed instanceof Element || removed.nodeType === Node.TEXT_NODE) {
          lifted.add(removed);
          batchOf(record.target).removed.push(removed);
        }
      }
      for (const added of Array.from(record.addedNodes)) {
        if (selfInserted.delete(added)) continue;
        if (!(added instanceof Element) || lifted.has(added)) continue;
        // A morph coming home from the transition layer is not an arrival — it is
        // the landing itself, and hiding it there IS the blink.
        if (added.closest(EXEMPT_SELECTOR)) continue;
        added.setAttribute(HELD_ARRIVAL_ATTR, "");
        heldArrivals.add(added);
        batchOf(record.target).added.push(added);
      }
    }

    for (const [node, firstOldValue] of textFirst) {
      const next = freezeInPlace(textFreeze.get(node), firstOldValue, node.nodeValue, (value) => {
        node.nodeValue = value;
      });
      if (next) textFreeze.set(node, next);
    }
    for (const [element, firsts] of attrFirst) {
      let frozen = attrFreeze.get(element);
      for (const [name, firstOldValue] of firsts) {
        const next = freezeInPlace(
          frozen?.get(name),
          firstOldValue,
          element.getAttribute(name),
          (value) => writeAttribute(element, name, value)
        );
        if (next) {
          if (!frozen) {
            attrFreeze.set(element, (frozen = new Map()));
            interceptWrites(element);
          }
          frozen.set(name, next);
        }
      }
    }

    for (const [target, batch] of batches) {
      if (batch.removed.length === 0) continue;
      // The whole region may itself have left the tree later in the batch
      // (an ancestor swap): its own removal was parked at that level.
      if (!target.isConnected) continue;
      // A removal with nothing arriving in ITS batch is still part of an
      // ongoing staged swap when the parent already holds an invisible
      // arrival: React reveals nested Suspense content in stages, and the
      // fallback's removal can trail the content's insertion by a whole
      // commit (measured: content inserted mid-transition, fallbacks removed
      // ~300ms later in a removal-only batch). A parent with NO held
      // arrival keeps the original rule — that removal is a semantic
      // disappearance (a closing overlay) and reflects live.
      const heldSibling =
        batch.added.find((added) => added.parentNode === target) ??
        Array.from(target.childNodes).find(
          (child) => child instanceof Element && heldArrivals.has(child)
        ) ??
        null;
      if (batch.added.length === 0 && !heldSibling) continue;
      for (const departed of batch.removed) {
        // Still in the document, so it moved. Parking it would pull it out of
        // where the app put it, and the release would then delete it.
        if (departed.isConnected) continue;
        selfInserted.add(departed);
        target.insertBefore(departed, heldSibling as Node | null);
        parkedDepartures.add(departed);
      }
    }
  };

  const observer = new MutationObserver(hold);

  observer.observe(scope, {
    childList: true,
    subtree: true,
    characterData: true,
    characterDataOldValue: true,
    attributes: true,
    attributeOldValue: true
  });

  return () => {
    // Writes of this very task are not delivered yet, and disconnecting drops
    // them: decide on them now, or the replay below overwrites them.
    hold(observer.takeRecords());
    observer.disconnect();
    for (const parked of parkedDepartures) {
      parked.parentNode?.removeChild(parked);
    }
    parkedDepartures.clear();
    for (const held of heldArrivals) {
      // Async-decode the arriving content's images BEFORE the reveal: the
      // rest-time landing paint must not block on a large decode either
      // (see imageDecodeHygiene.ts — the transition armor's last uncovered
      // stall), and a held subtree was invisible so nothing decoded yet.
      if (held instanceof HTMLElement) stampAsyncImageDecode(held);
      held.removeAttribute(HELD_ARRIVAL_ATTR);
    }
    heldArrivals.clear();
    // Replay the latest in-place values the transition reverted, in this same
    // commit, so the DOM converges on what React last wrote.
    for (const [node, freeze] of textFreeze) {
      if (node.isConnected) node.nodeValue = freeze.latest;
    }
    textFreeze.clear();
    for (const [element, frozen] of attrFreeze) {
      stopIntercepting(element);
      if (!element.isConnected) continue;
      for (const [name, freeze] of frozen) {
        // Still given back: the element left the freeze (the image hold took
        // it), so what it shows is already newer than `latest`.
        if (!freeze.givenBack) writeAttribute(element, name, freeze.latest);
      }
    }
    attrFreeze.clear();
    selfInserted.clear();
  };
}
