# Mission camera layout

The [camera director](../../apps/client/render/core/camera.ts) now prepares its layout in a separate method before choosing a viewpoint. The terrain version still selects the layout cache entry. Castle structures and lifts still update every frame so a cached layout follows changes to the world.

Ten focused camera checks passed, covering [gate focus](../../tests/client.frontier-focus.test.ts), [shrine clearance](../../tests/client.frontier-shrines.test.ts), [spectating](../../tests/client.frontier-spectator.test.ts), [motion](../../tests/client.motion.test.ts) and [terrain occlusion](../../tests/elevation.test.ts).
