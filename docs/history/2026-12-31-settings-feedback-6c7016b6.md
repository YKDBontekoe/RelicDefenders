# Keep controller preferences when resetting bindings

The [controller reset](../../apps/client/ui/settings.tsx) now restores only button assignments. Players can keep their preferred labels, vibration and dead zone. The [save status](../../apps/client/settings.ts) reports a failed browser write and clears the warning after the next successful write. The options continue to work in memory.

The [Settings fixture](../../tests/browser.hud.ts) reproduced a switch from PlayStation labels back to Auto when resetting buttons. It also checks the status after a simulated full browser store and a successful retry.
