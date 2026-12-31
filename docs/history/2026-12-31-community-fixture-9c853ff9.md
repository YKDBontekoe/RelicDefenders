# Bundle the community browser fixture once

The [community tests](../../tests/progress.community.test.ts) intercept API calls to give each browser a separate identity. Playwright disables the HTTP cache when routing requests. Even after the first page loaded, simultaneous reloads for a trade could spend the entire navigation timeout fetching individual modules from Vite.

The [fixture](../../tests/community.fixture.ts) now bundles the existing panels and styles once per test file. Vite serves that build and its public assets on loopback. Setup needs space for a temporary copy under `.artifacts/community`. Teardown closes the preview and removes that copy. Each test still opens its own browser and database pool. The 7.5-second page timeout, 120-second test timeout, screenshot sizes and transaction checks are unchanged.

A standalone build and HTTP check fetched the HTML, bundled script, stylesheet, fonts declaration and public artwork, then verified cleanup. Run `npm run test:integration -- --database` against disposable local services for the two-browser transaction and the other community scenarios.
