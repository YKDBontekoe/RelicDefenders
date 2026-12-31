# Close the ramp and gable at the landing

The [castle ramp](../../apps/client/render/world/castleWalls.ts) now has a timber deck cut vertically at both ends. Its upper face follows the walking grade to the landing. The gabled roof sits on a solid eave course, including its underside, with the pitch starting at the collision surface.

The [mesh probe](../../tests/art-castle-landings.test.ts) sampled actual deck and tile triangles. Before the change the ramp stopped 10.1 cm below the upper landing and the gable ended 18 cm below its eave. The ten cases now pass in all four orientations at both detail levels, including the adjoining floors, walks and platforms.
