---
"@flemo/core": patch
---

The restart watchdog no longer replays a screen transition from its first pose after a renderer stall longer than its deadline. Before restarting, it asks the scope's animation: one still on its clock is re-armed for the time left, one past its end gets one rendering step for its queued `animationend` and then resolves without a replay, and only an absent, idle or paused animation is restarted as before.
