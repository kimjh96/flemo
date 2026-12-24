# Transition lifecycle

`ScreenMotion.tsx` renders declarative state; `createTransitionEngine.ts` and `driveScreenLifecycle` own imperative behavior.

- [Hold and park before release](lifecycle/hold-and-release.md): render-time holds, parking, readiness, and clock anchoring.
- [Outer Part holds](lifecycle/outer-part-holds.md): stamping and releasing Parts mounted outside every screen and shared bar.
- [Release latency sampling](lifecycle/release-latency.md): why only the release run may record a sample.
- [Display-interval probe](lifecycle/display-interval-probe.md): when the running cadence probe arms, and when its window is discarded.
- [Release and transition](lifecycle/transition.md): transition startup, cold-side protection, and participant preparation.
- [Participants, spans, and status reports](lifecycle/participants-and-spans.md): binding status setters, promotion, span membership, resolution signals, and arrival-hold sides.
- [Perceptual cut and early landing](lifecycle/perceptual-landing.md): imperceptibility criteria and recovery exclusions.
- [Completion and layer settle](lifecycle/completion.md): resolution, cleanup, hold release, and compositor demotion.
