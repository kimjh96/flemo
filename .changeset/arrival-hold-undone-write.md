---
"@flemo/core": patch
---

Keep the last value the app wrote when a screen transition ends. Content that suspends and reveals during a transition no longer ends up hidden, and an attribute added and removed during it, such as `disabled`, no longer comes back.
