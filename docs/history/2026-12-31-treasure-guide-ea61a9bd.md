# Keep the guide in sight on the way out of a castle

From a furnished courtyard the [first light](../../apps/client/render/world/trailLights.ts) could start eleven metres behind the player. Keep it close on a sharp turn, then send it ahead again as the camera turns down the route. This also applies to mounted travel and reduced motion.

When the public collision layout gives no walking route, the [local guide](../../apps/client/render/world/trailPath.ts) can lead an owner to a reachable, finished entrance within the claim. It stops before the leaf and beyond the swing of a raised deck. The player still operates it and the lights wait for the confirmed opening. A visitor cannot operate someone else's entrances. Search is local, so another route may appear as more terrain comes into range.

The [rendering cases](../../tests/art-frontier.test.ts) cover the left, right and rear turns. The [path cases](../../tests/client.frontier-paths.test.ts) cover owner and visitor routes, both sides of the raised bridge, and the walk through after opening. The initial roadside marker stood underneath the moving deck. The revised position clears the same sweep the server checks.
