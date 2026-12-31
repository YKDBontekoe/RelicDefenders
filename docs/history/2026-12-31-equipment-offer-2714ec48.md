# Selecting equipment for a counteroffer

The buyer reached Edit offer, but the browser check timed out before it could select the purchased weapon. Playwright includes option text when reading the entire label wrapped around the [equipment picker](../../apps/client/ui/community/trade.tsx). The [collection playthrough](../../tests/browser.collection.ts) and [community check](../../tests/progress.community.test.ts) now find the combobox by its exact accessible name within the active editor. Both still select the auction winner's item by ID and require fresh consent after editing the trade.

The two failure captures showed the open editor on the buyer's side and the confirmed offer on the seller's. Inspection of the installed selector code confirmed why the label lookup missed the picker. Use `npm run test:integration -- --database` and `npm run test:collection` to exercise both flows.
