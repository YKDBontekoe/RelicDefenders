# Keep the crossroads useful after a claim

The live [siege playthrough](../../tests/browser.siege.ts) showed the relocated sign obscuring the core. The [claimed sign](../../apps/client/render/world/trailLights.ts) fits the existing protected strip at a lower height. Construction, scouting and siege views hide it for the participant. A visitor can still find an available site.

The [interaction check](../../tests/client.frontier-survey.test.ts) also caught the sign losing its village directions for a new owner. [Core actions](../../apps/client/play/fieldKit.ts) now include the nearby sign’s directions after the ordinary actions. The [scene test](../../tests/art-frontier.test.ts) checks the height, the arrow tips and the hidden state.
