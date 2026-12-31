# Weathered cart tracks

The [wheel grooves](../../apps/client/render/world/fieldTracks.ts) used a smooth stone material that hid the grit beneath them. They now use the same [packed soil](../../apps/client/render/core/field-shader.ts) as the road. Loose patches narrow the marks and soften their contrast. Both rims crumble independently along the route. Nearby tracks keep their shallow relief, while the distant road still uses the ground mesh alone. The wheels follow the same curves and leave collision unchanged.

The new [road test](../../tests/art-field-tracks.test.ts) caught the missing terrain flag and soil material on the original grooves. All four checks then passed, including surface variation, the signed Greenvale seam, embedded gravel and the six market squares.
