import assert from 'node:assert/strict';
import type { Locator, Page } from 'playwright-core';

type State = { down: number[]; axes: number[]; connected: boolean; tap?: true };
type ControllerWindow = Window & { fixturePad: State; pulses: number };
export async function controller(page: Page) {
  await page.addInitScript(() => {
    const target = window as unknown as ControllerWindow;
    target.fixturePad = { down: [], axes: [0, 0, 0, 0], connected: true };
    target.pulses = 0;
    Object.defineProperty(navigator, 'getGamepads', {
      value() {
        const { down, axes, connected } = target.fixturePad;
        if (!connected) return [null];
        // A tap is one sampled press. Multi-frame holds must still exercise the real repeat timer.
        if (target.fixturePad.tap) target.fixturePad = { down: [], axes, connected };
        return [
          {
            id: 'Controller test',
            mapping: 'standard',
            index: 0,
            connected,
            axes,
            vibrationActuator: {
              async playEffect() {
                target.pulses++;
              },
            },
            buttons: Array.from({ length: 17 }, (_, i) => ({
              pressed: down.includes(i),
              value: Number(down.includes(i)),
            })),
          },
        ];
      },
    });
  });
  const set = async (down: number[] = [], axes = [0, 0, 0, 0], connected = true) => {
    await page.evaluate(
      async (state) => {
        (window as unknown as ControllerWindow).fixturePad = state;
        await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
      },
      { down, axes, connected },
    );
  };
  const tap = async (i: number) => {
    await page.evaluate(async (index) => {
      const target = window as unknown as ControllerWindow;
      target.fixturePad = { down: [index], axes: [0, 0, 0, 0], connected: true, tap: true };
      await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
      if (target.fixturePad.tap) throw Error('Game did not poll the controller tap');
    }, i);
    await set();
  };
  const active = () => page.locator('html').evaluate((el) => el.classList.contains('padActive'));
  const focused = (el: Locator) => el.evaluate((node) => node === document.activeElement);
  const seek = async (el: Locator, direction = 5) => {
    await el.waitFor();
    for (let i = 0; i < 80; i++) {
      if (await focused(el)) return;
      await tap(direction);
    }
    assert.fail('Bumper navigation could not reach a visible control');
  };
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('rd.settings.2') ?? '{}'));
  const pulses = () => page.evaluate(() => (window as unknown as ControllerWindow).pulses);
  return { set, tap, active, focused, seek, stored, pulses };
}
