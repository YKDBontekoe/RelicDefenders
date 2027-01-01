# Cover the Headquarters pause menu on touch screens

The [touch fixture](../../tests/hud/touch.ts) opens the [pause menu](../../apps/client/ui/hud/menus.tsx) from a Headquarters snapshot, visits the World map, goes back and taps Return to camp. It checks that camp has one Play action and no duplicate Headquarters action.

The six emulated phone and tablet sizes passed, including landscape with side insets. The [fixture](../../tests/hud/preview.tsx) uses a local session response for the return. The [live browser scenario](../../tests/browser.mobile.ts) covers the server connection and renderer.
