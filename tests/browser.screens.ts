import assert from 'node:assert/strict';
import { base, out, browser, faults, createPage, button, shot, start } from './browser.driver';

const p = await createPage('layout');
async function measure(label: string) {
  await p.waitForTimeout(150);
  const problems = await p.evaluate(() => {
    const bad: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>(
      '.panel,.stage,header,footer,.row,.tabs,.mapTools,.tray,.campnav,.campr,.majorTabs,button,h2,h3',
    )) {
      // Map pins and skill captions intentionally float outside the central icon.
      if (!el.offsetWidth || el.offsetHeight < 1 || el.closest('.notices') || el.matches('.pin,.skillNode'))
        continue;
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      if (
        (el.scrollWidth > el.clientWidth + 4 && style.overflowX === 'visible') ||
        (el.scrollHeight > el.clientHeight + 6 && style.overflowY === 'visible')
      ) {
        bad.push(
          [
            el.className || el.tagName,
            (el.textContent || '').trim().slice(0, 35),
            el.scrollWidth - el.clientWidth,
            el.scrollHeight - el.clientHeight,
          ].join(' '),
        );
      }
    }
    return bad;
  });
  if (problems.length) faults.push(label + ' overflow: ' + problems.slice(0, 10).join(', '));
  if (label === 'Inventory') {
    const slots = await p.locator('.rackSlot').evaluateAll((nodes) =>
      nodes.map((node) => {
        const r = node.getBoundingClientRect();
        return [r.x, r.y, r.bottom];
      }),
    );
    assert.equal(slots.length, 16);
    assert.ok(
      slots[8][0] > slots[0][0] + 60 && slots[15][2] <= (p.viewportSize()?.height ?? 0) + 1,
      'Both gear columns must fit',
    );
  }
}
try {
  await start(p, base, 'Vale');
  const routes = [
    'Heroes',
    'Inventory',
    'Skills',
    'Companions',
    'Runes',
    'Codex',
    'Challenges',
    'Party & friends',
    'Run history',
    'Field guide',
    'Settings',
    'Account',
    'Play',
  ];
  for (const name of routes) {
    if (name === 'Account') await p.locator('.accountBadge').click();
    else await button(p, name).click();
    await p.locator('.campnav').waitFor({ state: 'hidden' });
    await p.locator('header').waitFor();
    await measure(name);
    await shot(p, name.replace(/\W+/g, '-').toLowerCase(), 300);
    await button(p, 'Back').click();
    await p.locator('.campnav').waitFor();
  }
  assert.deepEqual(faults, []);
} catch (e) {
  console.error((await p.locator('body').innerText()).slice(0, 260));
  await p.screenshot({ path: out + '/error.png' });
  throw e;
} finally {
  await browser.close();
}
