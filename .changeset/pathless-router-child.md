---
"@flemo/react": patch
---

Fix a `Router` without a `Slot` throwing `str is not iterable` when a header or any other element sits beside its `Route`s. The matching screen now renders, the extra element is left out, and the development warning still asks you to wrap the routes in a `Slot`.
