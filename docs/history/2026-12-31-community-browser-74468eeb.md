# Community browser setup and teardown

The [community fixture](../../tests/progress.community.test.ts) launched Chrome separately from the other browser checks. A full-size capture timed out on the first change from 1280 to 1920 pixels on the software adapter, and a final refresh sometimes reached a closed database pool. Launch through the [shared Chrome options](../../tests/browser.chrome.ts) so the fixture uses the same desktop compositing settings as the other panel tests. Close the browser before the development server and its database, including on setup failure.

Run `npm run test:integration -- --database` against disposable local services. The five browser scenarios keep the same page and test timeouts, including the 5120-pixel stock view, the trade confirmation round trip and the timed inventory batch.
