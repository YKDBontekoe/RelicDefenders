# Wait for the Headquarters minimap before measuring movement

Two software WebGPU runs recorded no walk samples. The HUD can appear before [the first battlefield frame](../../apps/client/frames.ts) releases the loading screen and starts drawing the minimap.

The [motion check](../../tests/browser.motion.ts) now waits for the screen to clear and the first pair of minimap timestamps to advance. This replaces the fixed 600 ms delay. A missing minimap fails during setup. Walk and sprint still have the same 1,040 ms sample window, minimum frame count, duplicate limit and stride checks.
