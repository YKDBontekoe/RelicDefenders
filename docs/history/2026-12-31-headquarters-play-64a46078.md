# Play opens Headquarters

The [camp menu](../../apps/client/ui/camp.tsx) has one Play action. It enters Headquarters or reclaims a reserved seat there. Rejoining a mission remains an explicit choice. Account now holds the guest link and playtime, and the challenge list itself opens Challenges.

The [courtyard](../../apps/client/ui/hud/courtyard.tsx) and pause menu offer World map. This adds a visit to Headquarters before starting a solo run. The [mission picker](../../apps/client/ui/world/launch.tsx) keeps a camp preview for that visit and otherwise offers the next chapter available to the party. Travel still uses the existing admission and vote paths.

With Chromium and SwiftShader, the keyboard path reached mission preparation through Play, World map and Start mission. The [desktop scenario](../../tests/browser.screens.ts) checks that Enter can activate the courtyard button and that a preview survives the trip.
