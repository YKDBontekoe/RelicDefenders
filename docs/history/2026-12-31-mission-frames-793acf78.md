# Mission frames during arrival

The [frame loop](../../apps/client/frames.ts) now selects the active mission in one place. This keeps the settings preview, resident exhibit and return to camp consistent while a new battlefield is loading. Movement cues still follow the drawn hero, and only a submitted frame can release the arrival screen. The [mobile scenario](../../tests/browser.mobile.ts) and [motion check](../../tests/browser.motion.ts) exercise this transition.
