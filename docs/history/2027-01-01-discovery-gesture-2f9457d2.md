# Wait for the realm discovery to become readable

The [title swipe check](../../tests/browser.realms.ts) continued while the discovery notice was still transparent. Chromium on SwiftShader received the next touch on Play as guest, but issued no click or sign-in request. A tap after the notice faded in reached hero creation.

The shared browser check now waits for the [notice](../../apps/client/ui/realmWindow.css) to reach full opacity before checking the scenery name and dots. This also replaces the desktop check’s fixed pause before the wheel gesture. Reduced motion shows the notice immediately. Both paths still require a single input to advance.
