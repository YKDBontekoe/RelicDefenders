import type { Page, Locator } from 'playwright-core';

export async function hudControls(page: Page, out: string, mobile: boolean) {
  const width = mobile ? 320 : 1280;
  await page.setViewportSize({ width, height: mobile ? 568 : 720 });
  const shot = (name: string) =>
    page.screenshot({ path: out + '/' + name + '-' + width + '.png', animations: 'disabled' });
  const press = (target: Locator) => (mobile ? target.tap() : target.click());
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  return { page, width, mobile, shot, press, button };
}

export type HudControls = Awaited<ReturnType<typeof hudControls>>;
