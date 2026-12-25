---
"@flemo/core": patch
"@flemo/react": patch
---

Keep the server-rendered screen mounted when a pushed page is reloaded. The screen takes its history entry's id in place instead of being discarded and mounted again, and a nested Router still finds the history it had before the reload.
