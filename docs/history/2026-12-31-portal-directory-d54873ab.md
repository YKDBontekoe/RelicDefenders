# Two travel guides in the Portal Chamber

The [resident directory](../../apps/client/play/visits.ts) groups Vaelor and Rowan without renumbering residents or changing saved room levels. The [map](../../apps/client/ui/tactical.tsx) labels them by name and places their portraits side by side at the chamber. Each visit still uses that resident’s approach point.

The [travel scenario](../../tests/browser.trailhead.ts) checks the two directory entries and Rowan’s portrait. The focused desktop trip checks that the two map buttons have separate bounds and that each one reaches its own conversation before the trip to Greenvale.
