import { chromeOptions, configureDebugGraphics, firstPatch } from './browser.chrome';
import assert from 'node:assert/strict';
import { chromium, type BrowserContextOptions, type Locator, type Page } from 'playwright-core';

type Scenario = (
  create: (options?: BrowserContextOptions, nativeGraphics?: boolean) => Promise<Page>,
  step: (label: string) => void,
) => Promise<void>;

// Only operate on the temporary server created by the integration runner.
// Never load an existing Chrome profile or record credentials, QR images,
// request bodies, room tokens, chat transcripts or browser state in artifacts.
export const origin = process.env.TEST_ORIGIN ?? '';
if (
  !/^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/.test(origin) ||
  !/^\/relic_ci_[a-f0-9]{16}_game$/.test(new URL(process.env.DATABASE_URL!).pathname)
)
  throw Error('Use npm run test:browser:accounts to start a private test server.');

export async function scenario(label: string, run: Scenario) {
  const browser = await chromium.launch(chromeOptions());
  const browsers = [browser];
  let checkpoint = 'starting browser';
  let faults = 0;
  const statuses: number[] = [];
  const create = async (options?: BrowserContextOptions, nativeGraphics = false) => {
    // A busy software GPU queue in headquarters can starve the next guest's
    // adapter request. Give simultaneous software players independent queues.
    let instance = browser;
    if (process.env.DEBUG_WEBGPU === 'swiftshader' && browser.contexts().length) {
      instance = await chromium.launch(chromeOptions());
      browsers.push(instance);
    }
    const p = await instance.newPage({
      viewport: { width: 1280, height: 720 },
      ...options,
      acceptDownloads: false,
    });
    p.setDefaultTimeout(15500);
    await configureDebugGraphics(p, nativeGraphics);
    p.on('pageerror', (error) => {
      faults++;
      const kind =
        error.message.match(
          /Pixel size changed|is not defined|Cannot read properties of (?:undefined|null)|is not a function|Failed to execute|WebGPU/,
        )?.[0] ?? 'Page error';
      const source = error.stack?.match(/assets\/[\w-]+\.js:\d+:\d+/)?.[0] ?? 'no source';
      console.error(checkpoint, kind, source);
    });
    p.on('console', (message) => {
      if (
        message.type() === 'error' &&
        /Content Security Policy|WebAssembly\.instantiate|Relic Defenders GPU error|uncaptured WebGPU/i.test(
          message.text(),
        )
      )
        faults++;
    });
    p.on('response', (r) => {
      if (r.status() >= 400) statuses.push(r.status());
    });
    return p;
  };
  const step = (title: string) => {
    checkpoint = title;
    console.log(label + ' · ' + title);
  };
  try {
    await run(create, step);
    assert.equal(faults, 0);
    console.log(label + ' verified.');
  } catch (error) {
    // Playwright exceptions can include the filled value and the page URL.
    const stack = error instanceof Error ? error.stack : '';
    const at =
      stack?.match(
        /browser\.(?:party|account|passkey|bench|controller|collection|graphics|mobile)\.ts:\d+:\d+/,
      )?.[0] ?? stack?.match(/browser\.session\.ts:\d+:\d+/)?.[0];
    const name =
      error instanceof Error && ['TimeoutError', 'AssertionError'].includes(error.name)
        ? error.name
        : 'Error';
    const category =
      error instanceof Error
        ? error.message.match(
            /__name is not defined|Pixel size changed|ReferenceError|TypeError|SyntaxError|No valid mouse placement|No valid SDK placement|Protocol error|Unsupported method|WebAssembly\.compile|strict mode violation|Target closed|TimeoutError/,
          )?.[0]
        : undefined;
    process.exitCode = 1;
    console.error(
      `${label} failed while ${checkpoint} (${category ?? name}, ${at ?? 'no source'}, ${faults} page errors, HTTP failures ${statuses.join(',') || 'none'}).`,
    );
  } finally {
    await Promise.all(browsers.map((b) => b.close()));
  }
}
export const button = (container: Page | Locator, name: string | RegExp) =>
  container.getByRole('button', { name, exact: typeof name === 'string' }).first();
export const click = (container: Page | Locator, name: string | RegExp) => button(container, name).click();
export const field = (p: Page, name: string) => p.getByLabel(name, { exact: true });
export const text = (container: Page | Locator, value: string) =>
  container.getByText(value, { exact: true }).first().waitFor();
export async function hero(p: Page, name: string) {
  await p.locator('.heroform input[maxlength]').fill(name);
  await click(p, 'Enter camp');
  await p.locator('.campnav').waitFor();
  await p.getByTitle(name, { exact: true }).first().waitFor({ state: 'attached' });
}
export async function guest(p: Page, name: string) {
  const response = await p.goto(origin);
  const csp = response?.headers()['content-security-policy'] ?? '';
  assert.ok(csp.includes("script-src 'self' 'wasm-unsafe-eval'"));
  assert.ok(!csp.includes("'unsafe-eval'"));
  // The mesh decoder relies on ordinary WebAssembly compilation in the game document.
  await p.evaluate(async () => {
    await WebAssembly.compile(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]));
  });
  await click(p, 'Play as guest');
  await hero(p, name);
  await firstPatch(p);
}
export async function account(p: Page) {
  await p.locator('.accountBadge').click();
  await field(p, 'Display name').waitFor();
}
export async function rename(p: Page, name: string) {
  await field(p, 'Display name').fill(name);
  await click(p, 'Save name');
  await text(p, 'Display name saved');
}
export async function camp(p: Page) {
  await click(p, 'Back');
  await p.locator('.campnav').waitFor();
}
