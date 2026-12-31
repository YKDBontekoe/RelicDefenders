# Recheck claims at the site of expired ruins

The [estate transaction](../../packages/db/frontier.ts) checks overlapping territory under the claim lock even when the buyer returns to their exact previous coordinates. A seven-day reservation can expire between visits. Another player may have paid for the plot before the field publishes their new castle.

The [PostgreSQL regression](../../tests/frontier.postgres.test.ts) reproduced two successful purchases of one plot after a real siege loss. It checks the final reserved millisecond, a new owner at expiry, and a stale claim from the former owner. The rejected purchase must leave the former owner's gold and pre-siege design intact.
