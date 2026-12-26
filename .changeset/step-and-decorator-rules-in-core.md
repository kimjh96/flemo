---
"@flemo/core": patch
"@flemo/react": patch
---

Export the rules a framework binding would otherwise have to write again from core, and have the React binding use them: who receives a step's params, where a screen's decorator and overlays are drawn, how a screen is laid out, which Router a navigation, part or morph belongs to, and the Router defaults. Steps, overlays and transitions behave as before.
