import assert from 'node:assert/strict';
import type { LaunchOptions, Page } from 'playwright-core';

/** Match the optional software WebGPU benchmark in a disposable gameplay tab. */
export async function configureDebugGraphics(page: Page, native = false) {
  // SwiftShader can spend a minute compiling and submitting the first scene.
  // Leave gameplay timing assertions and ordinary browser settings unchanged.
  if (process.env.DEBUG_WEBGPU === 'swiftshader') page.setDefaultTimeout(native ? 180000 : 90000);
  if (native || process.env.BENCH_LOW !== '1') return;
  await page.addInitScript(() => {
    if (!localStorage.getItem('rd.settings.2'))
      localStorage.setItem(
        'rd.settings.2',
        JSON.stringify({ scale: 0.5, lowEffects: true, multisample: false }),
      );
  });
}

/** Explicitly opt in for a headless software-adapter run. These switches are
 * test-only. Never enable them in a player session or the production client. */
export function chromeOptions(): LaunchOptions {
  return {
    channel: process.env.CHROME_CHANNEL || 'chrome',
    executablePath: process.env.CHROME_EXECUTABLE_PATH,
    headless: true,
    args: [
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      ...(process.env.DEBUG_WEBGPU ? ['--enable-unsafe-webgpu'] : []),
      ...(process.env.DEBUG_WEBGPU === 'swiftshader'
        ? [
            '--enable-features=Vulkan,WebGPU',
            '--use-vulkan=swiftshader',
            '--use-angle=swiftshader',
            // Keep browser compositing off the busy software GPU during guest creation.
            ...(process.env.WEBGPU_CAPTURE === '1' ? [] : ['--disable-gpu-compositing']),
          ]
        : []),
    ],
  };
}

/** A fresh player on a numbered release sees its notes before navigating camp. */
export async function firstPatch(page: Page, dismiss?: () => Promise<void>) {
  if (!Number(process.env.RELIC_PATCH)) return;
  const panel = page.getByRole('dialog', { name: 'Patch notes' });
  await panel.getByRole('heading', { name: 'What’s new' }).waitFor();
  if (dismiss) await dismiss();
  else await panel.getByRole('button', { name: 'Close', exact: true }).click();
  await panel.waitFor({ state: 'hidden' });
}

/** Watch from the first render so even a brief return to the title fails the test. */
export async function reloadSignedIn(page: Page, destination: 'camp' | 'create') {
  await page.addInitScript(() => {
    const observer = new MutationObserver(() => {
      const first = document.querySelector('.login, .campnav, .heroform');
      if (!first) return;
      document.documentElement.dataset.firstMenu = first.matches('.login')
        ? 'title'
        : first.matches('.campnav')
          ? 'camp'
          : 'create';
      observer.disconnect();
    });
    observer.observe(document, { subtree: true, childList: true });
  });
  await page.reload();
  await page.locator('html[data-first-menu]').waitFor({ state: 'attached' });
  assert.equal(await page.locator('html').getAttribute('data-first-menu'), destination);
}
