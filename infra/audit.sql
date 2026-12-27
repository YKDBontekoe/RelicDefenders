-- Machine-readable recovery proof. This must succeed on the source snapshot
-- and again on the restored database. No names, emails or tokens are emitted.
\set ON_ERROR_STOP on
DO $audit$
BEGIN
  IF EXISTS (
    WITH totals AS (
      SELECT owner, realm, currency, sum(change) AS amount
      FROM ledger_entries GROUP BY owner, realm, currency
    )
    SELECT 1 FROM balances AS current
    FULL JOIN totals AS committed USING (owner, realm, currency)
    WHERE current.amount IS DISTINCT FROM committed.amount
  ) THEN RAISE EXCEPTION 'Balance disagrees with ledger'; END IF;

  IF EXISTS (
    SELECT 1 FROM item_instances AS i
    LEFT JOIN heroes AS h ON (h.id,h.owner,h.realm)=(i.parent,i.owner,i.realm)
    LEFT JOIN item_instances AS g ON (g.id,g.owner,g.realm)=(i.parent,i.owner,i.realm)
    WHERE i.data->>'id' IS DISTINCT FROM i.id::text
       OR (i.kind='gear' AND i.data->>'location' IS DISTINCT FROM i.location)
       OR (i.location='equipped' AND (i.kind<>'gear' OR h.data->'gear'->>i.slot IS DISTINCT FROM i.id::text))
       OR (i.location='socket' AND (i.kind<>'rune' OR g.kind<>'gear' OR g.data->'sockets'->>i.slot IS DISTINCT FROM i.id::text))
  ) THEN RAISE EXCEPTION 'Invalid item location'; END IF;

  IF EXISTS (
    SELECT 1 FROM heroes AS h
    CROSS JOIN LATERAL jsonb_array_elements_text(h.data->'gear') WITH ORDINALITY AS item(id,position)
    WHERE item.id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM item_instances AS i
      WHERE i.parent=h.id AND i.slot=item.position-1 AND i.id::text=item.id AND i.location='equipped'
    )
  ) OR EXISTS (
    SELECT 1 FROM item_instances AS gear
    CROSS JOIN LATERAL jsonb_array_elements_text(gear.data->'sockets') WITH ORDINALITY AS rune(id,position)
    WHERE gear.kind='gear' AND rune.id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM item_instances AS i
      WHERE i.parent=gear.id AND i.slot=rune.position-1 AND i.id::text=rune.id AND i.location='socket'
    )
  ) THEN RAISE EXCEPTION 'Missing item or rune'; END IF;

  IF EXISTS (
    SELECT 1 FROM companions c
    LEFT JOIN heroes h ON (h.owner,h.realm,h.id)=(c.owner,c.realm,c.hero)
    WHERE c.hero IS NOT NULL AND h.data->>'pet' IS DISTINCT FROM c.id::text
  ) OR EXISTS (
    SELECT 1 FROM heroes h
    WHERE h.data->>'pet' IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM companions c WHERE c.hero=h.id AND c.id::text=h.data->>'pet'
    )
  ) THEN RAISE EXCEPTION 'Missing or misplaced companion'; END IF;

  -- Escrow has one backing instance per gear or rune offer. Stackables and
  -- currency instead leave spendable balances when the offer is reserved.
  IF EXISTS (
    WITH reservations AS (
      SELECT owner, realm, data #>> '{sale,kind}' AS kind,
        coalesce(data #>> '{sale,gear,id}', data #>> '{sale,rune,id}') AS item
      FROM market_listings WHERE data #>> '{sale,kind}' IN ('gear','rune')
      UNION ALL
      SELECT CASE WHEN side=1 THEN t.owner ELSE t.target END, t.realm, asset.kind, asset.item
      FROM trade_sessions t
      CROSS JOIN LATERAL jsonb_array_elements(t.data->'offers') WITH ORDINALITY AS entry(offer,side)
      CROSS JOIN LATERAL (VALUES ('gear',offer->>'item'),('rune',offer->>'rune')) AS asset(kind,item)
      WHERE asset.item IS NOT NULL
    ), expected AS (
      SELECT owner, realm, kind, item, count(*) AS copies
      FROM reservations GROUP BY owner, realm, kind, item
    ), held AS (
      SELECT owner, realm, kind, id::text AS item FROM item_instances WHERE location='escrow'
    )
    SELECT 1 FROM expected FULL JOIN held USING(owner,realm,kind,item)
    WHERE expected.copies IS DISTINCT FROM 1 OR held.item IS NULL
  ) THEN RAISE EXCEPTION 'Missing, duplicate or unclaimed escrow item'; END IF;

  IF EXISTS (
    SELECT 1 FROM realm_memberships r
    WHERE r.state->>'awaitingEntry'='true' AND (
      r.realm<>'seasonal' OR
      EXISTS (SELECT 1 FROM balances b WHERE (b.owner,b.realm)=(r.owner,r.realm) AND b.amount<>0) OR
      EXISTS (SELECT 1 FROM heroes h WHERE (h.owner,h.realm)=(r.owner,r.realm)) OR
      EXISTS (SELECT 1 FROM item_instances i WHERE (i.owner,i.realm)=(r.owner,r.realm)) OR
      EXISTS (SELECT 1 FROM companions c WHERE (c.owner,c.realm)=(r.owner,r.realm))
    )
  ) THEN RAISE EXCEPTION 'Closed season contains untransferred progress'; END IF;

  -- Archived releases before the journal migration have no pending table.
  IF to_regclass('public.pending_rewards') IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM pending_rewards p
      WHERE p.reward->>'playerId' IS DISTINCT FROM p.owner::text
         OR p.reward #>> '{config,runId}' IS DISTINCT FROM p.run_id::text
         OR p.reward->>'key' IS DISTINCT FROM p.checkpoint
         OR (p.reward ? 'protectedId' AND NOT EXISTS (
           SELECT 1 FROM jsonb_array_elements(p.reward->'loot') AS item
           WHERE item->>'id'=p.reward->>'protectedId'
         ))
    ) THEN RAISE EXCEPTION 'Inconsistent pending settlement'; END IF;
  END IF;

  IF EXISTS (
    SELECT 1 FROM drop_claims d LEFT JOIN checkpoints c USING(owner,realm,run_id,checkpoint)
    WHERE c.owner IS NULL
  ) OR EXISTS (
    SELECT 1 FROM checkpoints AS c LEFT JOIN receipts AS r
    ON r.owner=c.owner AND r.realm=c.realm AND r.operation='reward:'||c.run_id||':'||c.checkpoint
    WHERE r.owner IS NULL
  ) THEN RAISE EXCEPTION 'Missing settlement receipt'; END IF;
END;
$audit$;

SELECT jsonb_build_object(
  'format', 1,
  'players', (SELECT count(*) FROM players),
  'identities', (SELECT count(*) FROM player_identities),
  'heroes', (SELECT count(*) FROM heroes),
  'items', (SELECT count(*) FROM item_instances),
  'companions', (SELECT count(*) FROM companions),
  'balances', (SELECT count(*) FROM balances),
  'ledger', (SELECT count(*) FROM ledger_entries),
  'receipts', (SELECT count(*) FROM receipts),
  'checkpoints', (SELECT count(*) FROM checkpoints),
  'drops', (SELECT count(*) FROM drop_claims),
  'market', (SELECT count(*) FROM market_listings),
  'trade_sessions', (SELECT count(*) FROM trade_sessions),
  'transfers', (SELECT count(*) FROM transfers),
  'season_transfers', (SELECT count(*) FROM season_transfers)
);
