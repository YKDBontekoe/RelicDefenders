import { firstPatch } from './browser.chrome';
import assert from 'node:assert/strict';
import type { Locator, Page } from 'playwright-core';
import { npcs } from '../packages/content';
import { button, click, field, origin, scenario, text } from './browser.session';

type State = { down: number[]; axes: number[]; connected: boolean };
type ControllerWindow = Window & { fixturePad: State; pulses: number };
async function controller(page: Page) {
  await page.addInitScript(() => {
    const target = window as unknown as ControllerWindow;
    target.fixturePad = { down: [], axes: [0, 0, 0, 0], connected: true };
    target.pulses = 0;
    Object.defineProperty(navigator, 'getGamepads', {
      value() {
        const { down, axes, connected } = target.fixturePad;
        if (!connected) return [null];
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
    await set([i]);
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
  return { set, tap, active, focused, seek, stored };
}

await scenario('Controller', async (create, step) => {
  const p = await create();
  const { set, tap, active, focused, seek, stored } = await controller(p);
  const sent = new Set<string>();
  p.on('websocket', (socket) =>
    socket.on('framesent', ({ payload }) => {
      if (!Buffer.isBuffer(payload) || !payload.includes('requestId')) return;
      for (const action of ['ping', 'draw', 'train', 'visit']) if (payload.includes(action)) sent.add(action);
    }),
  );
  step('checking idle detection, the dead zone and menu activation');
  await p.goto(origin);
  const enter = button(p, 'Play as guest');
  await enter.waitFor();
  await set([], [0.08, 0, 0, 0]);
  await set();
  assert.equal(await active(), false);
  step('entering as a guest and creating a hero using only the controller');
  await seek(enter);
  await tap(0);
  await seek(button(p, 'Enter camp'), 4);
  await tap(0);
  await p.locator('.campnav').waitFor();
  await firstPatch(p, () => tap(1));
  await tap(1);
  const nav = p.locator('.settingsNav');
  await nav.waitFor();
  assert.ok(await active());
  assert.ok(await focused(button(nav, 'Graphics')));
  step('navigating with the D-pad and bumpers, then adjusting a slider');
  await tap(13);
  assert.ok(await focused(button(nav, 'Camera & controls')));
  await tap(0);
  const fov = field(p, 'Vertical field of view');
  await seek(fov);
  await tap(14);
  assert.equal(await fov.inputValue(), '65');
  await tap(5);
  assert.ok(await focused(field(p, 'Camera distance')));
  await tap(4);
  assert.ok(await focused(fov));

  step('switching labels and previewing, cancelling, then saving a controller swap');
  await seek(button(nav, 'Controller'), 4);
  await tap(0);
  await text(p, 'Controller test');
  const layout = p.locator('.pref select').first();
  await seek(layout);
  await tap(15);
  assert.equal(await layout.inputValue(), 'Xbox');
  await tap(15);
  assert.equal(await layout.inputValue(), 'PlayStation');
  const cross = field(p, 'Cross');
  await seek(cross);
  await tap(15);
  assert.equal(await cross.inputValue(), 'sprint');
  assert.equal((await stored()).pad[0], 'jump');
  await tap(1);
  assert.equal(await cross.inputValue(), 'jump');
  for (let i = 0; i < 3; i++) await tap(15);
  await tap(0);
  assert.equal(await cross.inputValue(), 'dodge');
  assert.equal(await field(p, 'Circle').inputValue(), 'jump');
  assert.deepEqual((await stored()).pad.slice(0, 2), ['dodge', 'jump']);
  step('feeling the vibration strength while moving its slider');
  const pulses = () => p.evaluate(() => (window as unknown as ControllerWindow).pulses);
  assert.equal(await pulses(), 0);
  await seek(field(p, 'Vibration'));
  await tap(14);
  assert.ok((await stored()).rumble < 100);
  assert.ok((await pulses()) > 0);
  step('switching to keyboard and cancelling a destructive modal without changing settings');
  await click(p, 'Keyboard & mouse');
  assert.equal(await active(), false);
  await click(p, /Interact \/ revive/);
  await p.keyboard.press('j');
  await text(button(p, /Rotate/), 'F');
  await click(p, 'Graphics');
  await click(p, 'Reset all');
  await p.locator('.modal').waitFor();
  await set([], [0.7, 0, 0, 0]);
  await set();
  assert.ok(await p.locator('.modal :focus').count());
  await tap(1);
  await p.locator('.modal').waitFor({ state: 'hidden' });
  assert.equal((await stored()).fov, 65);
  await tap(1);
  await p.locator('.campnav').waitFor();
  await p.mouse.move(17, 21);
  assert.equal(await active(), false);
  step('reloading the guest and verifying both input profiles');
  await p.reload();
  await click(p, 'Continue');
  await p.locator('.campnav').waitFor();
  const saved = await stored();
  assert.deepEqual(saved.pad.slice(0, 2), ['dodge', 'jump']);
  assert.equal(saved.layout, 'PlayStation');
  assert.equal(saved.bindings.use, 'KeyJ');
  assert.equal(saved.bindings.rotate, 'KeyF');
  assert.equal(saved.fov, 65);
  await set([], [0, -1, 0, 0]);
  await set();
  assert.ok(await active());
  await seek(button(p, 'Headquarters'), 4);
  await tap(0);
  await p.locator('.hud').waitFor();

  step('walking through the castle gate and opening Indoor siege from the throne');
  const throne = button(p, 'Plan an indoor siege');
  await set([], [0, -1, 0, 0]);
  try {
    await throne.waitFor();
  } finally {
    await set();
  }
  await text(throne, '△');
  await tap(3);
  const room = field(p, 'Indoor map');
  await room.waitFor();
  assert.equal(await room.inputValue(), '0');
  await button(p, 'Propose mission').waitFor();
  await tap(1);
  await throne.waitFor();
  await p.keyboard.press('j');
  await room.waitFor();
  await p.keyboard.press('Escape');
  await throne.waitFor();
  await set([], [0, 1, 0, 0]);
  await throne.waitFor({ state: 'hidden' });
  await set();
  await p.locator('.hud').waitFor();

  step('using the map button, pinging, building and drawing with the right stick');
  await tap(8);
  const map = p.locator('.hud.tactical');
  await map.waitFor();
  await tap(7);
  assert.ok(sent.has('ping'));
  await tap(2);
  await map.locator('.buildTray').waitFor();
  for (const [i, key] of [4, 5, 13, 14].entries()) {
    await tap(key);
    assert.equal(await map.locator('.buildTray .slot').nth(i).getAttribute('aria-pressed'), 'true');
  }
  await tap(1);
  await map.locator('.buildTray').waitFor({ state: 'hidden' });
  await seek(button(map, 'Draw route'));
  await tap(0);
  await button(map, 'Stop drawing').waitFor();
  await set([7], [0, 0, 1, 0]);
  await p.waitForTimeout(140);
  await set();
  assert.ok(sent.has('draw'));
  await tap(1);
  await map.locator('.residentPin').first().waitFor();
  step('visiting a resident and navigating the conversation');
  const npc = npcs[4];
  await seek(button(map, 'Visit ' + npc.name), 4);
  await tap(0);
  const meet = button(p, 'Talk to ' + npc.name);
  await meet.waitFor();
  assert.ok(sent.has('visit'));
  await text(meet, '△');
  // The dialog must own focus as soon as its controls are mounted. A delayed
  // autofocus could steal the first D-pad move after the dialog is visible.
  await p.evaluate(() => {
    const observer = new MutationObserver(() => {
      const initial = document.querySelector('.conversation .serviceChoice');
      if (!initial) return;
      observer.disconnect();
      document.documentElement.dataset.conversationFocused = String(document.activeElement === initial);
    });
    observer.observe(document.body, { subtree: true, childList: true });
  });
  await tap(3);
  const conversation = p.getByRole('dialog', { name: npc.name });
  await conversation.waitFor();
  await text(conversation, npc.greeting);
  assert.equal(
    await p.locator('html').getAttribute('data-conversation-focused'),
    'true',
    'Delayed focus on the resident service',
  );
  await tap(13);
  assert.ok(
    await focused(button(conversation, npc.topics[0].question)),
    'D-pad move lost to a delayed focus',
  );
  await tap(0);
  await text(conversation, npc.topics[0].reply);
  await tap(1);
  await meet.waitFor();
  await tap(3);
  await conversation.waitFor();
  await tap(0);
  step('changing training targets without stepping into underlying controls');
  const training = p.locator('.training');
  await training.waitFor();
  await tap(15);
  assert.equal(await training.locator('select').inputValue(), '0');
  await tap(5);
  assert.ok(await focused(button(training, 'Reset targets')));
  await tap(0);
  assert.ok(sent.has('train'));
  await tap(1);
  await training.waitFor({ state: 'hidden' });

  step('selecting a wheel option with the stick and trigger, then cancelling placement');
  await tap(9);
  await p.locator('.wheel').waitFor();
  await set([], [1, 0, 0, 0]);
  await set();
  sent.delete('ping');
  await set([7]);
  await map.waitFor();
  await set();
  assert.ok(!sent.has('ping'), 'Trigger carried over from wheel into tactical map');
  await tap(8);
  await map.waitFor({ state: 'hidden' });
  step('checking the pause shortcut and deployment controls');
  await set([9]);
  await set([8, 9]);
  await set();
  await p.locator('.pause').waitFor();
  await tap(1);
  await p.locator('.pause').waitFor({ state: 'hidden' });
  await p.locator('.hud').waitFor();
  await tap(12);
  await p.locator('.buildTray').waitFor();
  await tap(5);
  assert.equal(await p.locator('.buildTray .slot').nth(1).getAttribute('aria-pressed'), 'true');
  await tap(1);
  await p.locator('.buildTray').waitFor({ state: 'hidden' });

  step('disconnecting mid-attack and attaching a controller with a held button');
  await p.locator('.hud.exploring').waitFor();
  await set([7]);
  await p.locator('.hud .gun').waitFor();
  await set([], [0, 0, 0, 0], false);
  assert.equal(await active(), false);
  await p.locator('.hud.exploring').waitFor();
  await set([9]);
  await set();
  assert.equal(await p.locator('.wheel').count(), 0);
  assert.equal(await active(), false);
  await tap(9);
  await p.locator('.wheel').waitFor();
  await tap(3);
  await p.locator('.pause').waitFor();
  await seek(button(p, 'Return to camp'));
  await tap(0);
  await p.locator('.campnav').waitFor();
});
