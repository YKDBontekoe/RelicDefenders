# Read the fires with the map open

The [optional map](../../apps/client/ui/castle/scoutMap.tsx) centers on the defended castle while preparing or fighting a siege. It shares the [fire position](../../apps/client/render/core/scouting.ts) with the 3D beacons. The [report](../../apps/client/play/siegeChart.ts) previews the opening wave and then reads the server's locked wave or next wave estimate. Only public geometry goes into the plan. Neighbors browsing the ordinary road atlas keep their destinations.

[Simulation checks](../../tests/client.frontier-scouting.test.ts) cover first and second waves, a helper with another castle, spectators, all eight headings and all five radii. The [desktop](../../tests/browser.siege.ts), [controller](../../tests/browser.fieldpad.ts) and [touch](../../tests/browser.fieldtouch.ts) scenarios open the map without accepting the siege.
