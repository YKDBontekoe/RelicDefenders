# Trees along the Open World roads

The [Open World groves](../../apps/client/render/world/fieldGrove.ts) use three seeded shapes for each species. Each [fir](../../apps/client/render/world/fieldFirs.ts) carries individual overlapping sprays, with snow on the upper faces in Frostpass. The [broadleaf trees](../../apps/client/render/world/fieldCanopies.ts) carry leaves on crooked forks, apples hang from short stems and the Wetlands willows have trailing fronds. The shared [bark mesh](../../apps/client/render/world/fieldBark.ts) flares into buried roots and carries glowing shelf fungi in Oldwood.

Both detail levels keep the same planting positions, crown centres and major branch paths. Distant trees omit smaller leaves and bark details. Campaign scenery, the camera’s clearing rules, collision and the world seed are unchanged.

The [tree geometry tests](../../tests/art-field-trees.test.ts) check closed branch bends, finite normals, burial along slopes, crown dimensions across detail changes and deterministic returns. Review the player-height views with `node --import tsx tests/art/capture.ts field0crossroads-stillplate field1-stillplate field2wayside-stillplate field5wayside-stillplate`.
