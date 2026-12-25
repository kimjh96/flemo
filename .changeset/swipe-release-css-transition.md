---
"@flemo/core": patch
---

Run the release of a declared swipe as a CSS transition, so navigating while a cancelled swipe is still returning no longer makes the screen jump. Keep an inline `transition` you set on an element when a swipe or a navigation ends; it was cleared before.
