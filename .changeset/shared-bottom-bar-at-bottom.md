---
"@flemo/core": patch
"@flemo/react": patch
"@flemo/web": patch
---

Place a `sharedBottomBar` at the bottom of the screen when `systemNavigationBarHeight` is not set. It used to appear at the top. Correct the Screen docs, which said that `Screen` reserves the safe areas without a height.
