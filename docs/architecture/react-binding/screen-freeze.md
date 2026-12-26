# Screen and freeze

`Screen.tsx` composes `ScreenFreeze` and `ScreenMotion`, calculating freeze through core's `computeScreenFreeze(Mode)`. Core's `freezeSchedule` decides when it lands: `settleFrozen` and `settleReleased` say what the rendering commit already shows, and `scheduleFreeze` and `scheduleRelease` run the waits. The components keep only the state and call these from render and from an effect.

`ScreenFreeze` uses React `<Activity>`. Hidden mode preserves DOM, scroll, and state but unmounts effects. A deeply covered screen's COMPLETED effect therefore never runs; transition teardown performs cleanup instead. Mount effects rerun on every unfreeze, which `eagerlyDecodeImages` relies on.

For the direct previous screen, freezing is deferred by 600ms (`scheduleFreeze`), keeping it live across convergence. The device A/B measured approximately 0.2 dropped frames per transition over 117 transitions. On desktop Blink, `ScreenFreeze` further debounces hiding by 3s, as core's `scheduleRelease` decides, so a quick detail-and-back avoids hide/unhide raster thrash.

Activity hiding disconnects `ScreenMotion` layout effects, so shared-bar cleanup unregisters the entry. State and measurement refs survive. Unfreeze registration republishes the complete ID and height before the observer reconnects. Do not move measurement solely into an effect or restore a registry window containing identity without height.
