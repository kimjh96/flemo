---
"@flemo/core": patch
"@flemo/react": patch
---

Keep a popped screen gone while the browser runs flemo's own step back late. The history sync's convergence pass now waits until that step back's popstate arrives, up to the transition gate's backstop. This covers Routers hosted by `RouterScopeProvider` too.
