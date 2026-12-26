---
"@flemo/core": patch
---

Fix a page freeze when an app's own `MutationObserver` read or rewrote `element.style` during a transition. Reading a style no longer changes the DOM.
