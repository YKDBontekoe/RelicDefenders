# Show a resident's own face throughout a visit

On a cold arrival the first close-up could briefly use the distant silhouette while the detailed model was still being built. [Attendants](../../apps/client/render/world/people.ts) use the local detailed recipe when a visitor is in speaking range or the camera is framing the speaker. This can add work on first contact. The worker still prepares the other nearby models. The same dialogue and focus rules apply to all residents.

The [resident tests](../../tests/art-assets.test.ts) exercise all fourteen arrivals, a nearby passerby and the opening and closing blends with reduced detail. The deferred path originally appeared on arrival. It now stays out of the conversation. The [Outskirts visit](../../tests/browser.trailhead.ts) also checks for an unlocked cursor and the [siege playthrough](../../tests/browser.siege.ts) counts travel proposals without keeping the contents.
