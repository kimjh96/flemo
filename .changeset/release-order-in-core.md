---
"@flemo/core": patch
"@flemo/react": patch
---

Export `releaseAnimHold` from core, which owns the order a screen's hold is released in, and have the React binding use it. Transitions behave as before.
