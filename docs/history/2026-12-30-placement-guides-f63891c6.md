# Show the front and footprint of castle pieces

The [building controls](../../apps/client/play/fieldPlacement.ts) allow finer turns for freestanding furnishings in Free mode. Structural joints retain right angles. The [placement bounds](../../packages/content/frontier/placement.ts) also drive collision and service reach. A rotated rectangular piece reserves the smallest enclosing axis-aligned rectangle, so the corners take up a little extra room.

[Ground markers](../../apps/client/render/world/castleGuides.ts) show the facing, the uphill direction of a ramp and the base of suspended defenses. Staged and relocating towers retain their model, tier and mount. [Rotation checks](../../tests/client.frontier-rotation.test.ts) cover grid alignment, overlapping corners, a rejected structural angle and a four-piece gallery.
