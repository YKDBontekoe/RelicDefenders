# Dress the castle interior

The [Window wall, Rug and Oak chair](../../apps/client/render/world/castleHall.ts) use the existing castle palettes, glass, gilding and textile materials. The gallery camera exercise exposed a rug fading when it lay at the hero's feet. Keep rugs opaque underfoot and keep ordinary camera cutaways on raised obstacles.

The [furnishing checks](../../tests/art-frontier.test.ts) test both detail levels and all four colors against the shared placement bounds. They caught the carved back of the chair protruding from its reserved space. The carving now sits within the frame.
