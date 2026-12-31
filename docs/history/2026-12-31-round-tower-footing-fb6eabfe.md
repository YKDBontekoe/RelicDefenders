# Keep weapons on the round tower deck

A Watchtower or Defense tower reserves a square, leaving its upper corners empty. An Engineer could buy a Bolt turret in that empty space. [Construction checks](../../packages/content/frontier/placement.ts) now use the same deck radius and pier width as the [stonework](../../apps/client/render/world/castleWalls.ts). A base can project past the edge if it still touches the deck or a pier. Moving a complete old castle preserves its offsets.

The [landing tests](../../tests/client.frontier-landings.test.ts) exercise all four corners, rejected spending and a partial base on a pier. They also build the [furnished garrison](../../tests/frontier.fort.ts) with its four Ballistas at their original offsets.
