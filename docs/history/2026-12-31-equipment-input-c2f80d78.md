# Distinguish a tap from held input during browser checks

On a slow software adapter, a simulated two-frame bumper press could exceed the game's repeat delay. The [controller fixture](../../tests/controller.fixture.ts) now releases a tap after the game reads it once. The existing holds still drive continuous movement, trigger gating and repeat behavior. The [focus assertions](../../tests/browser.controller.ts) are unchanged.

The [collection scenario](../../tests/browser.collection.ts) previously timed out waiting for a save response after one drag event. It now checks the purchased weapon is selected, moves it across the inventory, waits for the destination to highlight and verifies the equipped item in the response. This separates selection, aiming and persistence failures without logging identifiers or response bodies.
