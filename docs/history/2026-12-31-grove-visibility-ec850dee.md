# Roadside planting and sightlines

The [grove renderer](../../apps/client/render/world/fieldGrove.ts) checks sight distance and the open crossroads in one place. Low detail uses the original plant index to thin distant trees, so it leaves the same trunks along the path each time a rider returns. The change keeps the visibility decisions separate from selecting plants and drawing them.

The [roadside checks](../../tests/art-waysides.test.ts) exercise the approach to each village and the fields near the start. The [terrain checks](../../tests/art-frontier-seams.test.ts) also look for nearby trees in both detail settings.
