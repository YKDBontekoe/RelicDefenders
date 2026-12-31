# Prepare the community panels before browser navigation

The [community tests](../../tests/progress.community.test.ts) captured blank pages during a concurrent integration run. Each test creates its own Vite server and serves a virtual entry for the panels. The server now transforms the same entry the page imports and waits for its static imports before launching Chrome. A missing entry or a transform error fails setup directly.

The 7.5-second browser timeout, 120-second test limit, full-size screenshots and transaction checks remain in place. Run `npm run test:integration -- --database` against disposable local services to exercise the five browser cases.
