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
