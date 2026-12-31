# Give resident visits the full reply window

On a slow Headquarters load, Inventory → Forge could leave a guest by the canal. The [shortcut](../../apps/client/play/visits.ts) previously counted time spent opening the portal against the nine seconds allowed for the resident. Keep the pending choice while joining. Send once for the current visit when the room is available, even if its first frame was late. Keep the reply deadline and the server's proximity and conversation checks.

The [Headquarters playthrough](../../tests/browser.headquarters.ts) holds the initial admission for 9.2 seconds before the server allocates a seat. It verifies one request, Brann's greeting and the service before continuing through the other residents. The extra time is confined to this scenario.
