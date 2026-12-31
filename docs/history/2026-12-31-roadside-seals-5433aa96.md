# Give roadside caches a collection of their own

Keep the existing treasure cells, IDs and reopening times. The [seeded marks](../../packages/content/frontier/finds.ts) give each kind its own [silhouette](../../apps/client/render/world/trailside.ts). Distant coffers can provide the Key if a holding covers the one in Greenvale. Previous searches retain their cooldown and award a seal on the next visit.

[Searching](../../packages/sim/frontier/roads.ts) records one private bit per kind and awards the table design on the sixth. The [guide](../../apps/client/play/wayfinding.ts) uses the known land seed and skips recently visited sites. A distant holding can still cover the destination. On arrival in the streamed area the guide checks the visible landmarks and switches trails if necessary.

The [claim and construction cases](../../tests/sim.frontier-finds.test.ts), [route checks](../../tests/client.frontier-finds.test.ts) and [model checks](../../tests/art-trailside.test.ts) cover one-time bonuses, saved marks, visitor privacy, occupied land, all liveries and the open and closed chest. The miniature flagpole exceeded the desk by one centimetre on its first pass. Lowering its tip keeps the model inside its placement preview.
