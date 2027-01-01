# Floating names in Headquarters and missions

[Nameplates](../../apps/client/play/nameplates.ts) use a soft fade under the lettering to keep it legible against bright scenery. Removing the gold frames makes the portraits larger in the same space. Gate shapes, rarity symbols, distance, health and the [placement rules](../../apps/client/play/labels.ts) still carry their original information. The backdrop is painted into the cached sprite so its gradients stay out of the frame loop.

Compared labels on light and dark backgrounds and inspected a WebGPU mission in Chromium with SwiftShader. The [browser fixture](../../tests/hud/preview.tsx) draws each resident portrait and checks the center for gaps. It caught the empty crops for Vesper and Rowan before the latest [portrait fixes](../../apps/client/play/emblems.ts) landed. The [HUD runner](../../tests/browser.hud.ts) prepares both mesh dependencies before the first capture so loading the crowd does not trigger a page reload.
