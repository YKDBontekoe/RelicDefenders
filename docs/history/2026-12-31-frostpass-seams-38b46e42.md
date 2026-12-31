# Snow and ice at the Frostpass shore

A straight line crossed the frozen lake at x = −576. Each 48 m square restarted the [grain texture](../../apps/client/render/core/shaders.ts) after 3.792 repeats. Both brush layers repeat together every kilometre, so [Open World terrain](../../apps/client/render/world/frontier.ts) now keeps whole kilometres on the instance and the remainder in the mesh. This keeps local coordinates small at the world limits. Visibility and tree placement still use world metres.

[Terrain edges](../../apps/client/render/world/fieldSurface.ts) sample the slope on both sides so the lighting also agrees without loading the next square. The extra height samples apply only at the rim. [Mesh tests](../../tests/art-frontier-seams.test.ts) reproduced the texture jump and compare brush phase, normals and ground height across the Frostpass shore, positive and negative kilometre boundaries and distant map edges.
