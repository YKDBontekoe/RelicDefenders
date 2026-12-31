# Playtime by Open World biome

The [room clock](../../apps/server/rooms.ts) asks the [Open World party](../../apps/server/frontier.ts) for each connected member's current biome and hero. A shared field has a different view for every traveler. Reading one viewer's frame would miss distant party members and could count neighbors twice. Orders at a castle count as activity. Held seats and the normal five-minute idle rule still apply.

The [playtime list](../../apps/client/ui/playtime/places.ts) groups visits by biome under Open World, separate from Campaign and Indoor Siege maps with the same numbers. [Room tests](../../tests/server.rooms.test.ts) exercise a trip through Rowan with a second party nearby, a change of biome, idling and a disconnect. [Playtime tests](../../tests/playtime.test.ts) check the names and totals.
