# Inspecting kill density on the mission report

Bright route arrows and the red carpet in Crown Hall made the old orange glows hard to distinguish. The [report](../../apps/client/ui/results/battlefield.tsx) now dims the ground and uses a violet-to-gold key for each region. Selecting a gate brings back its moving arrows. The [inspector](../../apps/client/ui/results/heat.tsx) reads the original party count on hover, tap or keyboard focus. The key distinguishes an empty region, a one-kill peak and a hidden layer.

The [terrain shader](../../apps/client/render/core/density-shader.ts) interpolates a packed 16 × 16 grid in the existing terrain pass. The floor, stairs and [Crown Hall carpet](../../apps/client/render/world/cloister.ts) receive the same marks. A point shows the center of the server’s measured area, which can fall beside a narrow route. A square-root scale keeps quieter lanes visible next to a busy entrance.

[Renderer tests](../../tests/art-report.test.ts) cover sparse and dense samples, picking past cutaway walls, the runner and gate selection. [Report checks](../../tests/hud/results.ts) exercise the key and previous regions. Local Chromium captures used the SwiftShader debugging adapter, a simulated first-wave Crown Hall defeat and a four-player Emberfall Keep fixture.
