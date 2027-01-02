import assert from 'node:assert/strict';
import { classes, indoorMaps, maps, modes } from '../packages/content';
import { base, out, browser, faults, createPage, button, shot, start } from './browser.driver';
import { desktopRealms } from './browser.realms';
import { deferredLoading } from './browser.startup';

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
  await deferredLoading();
  await start(p, base, 'Vale');
  await desktopRealms(p);
  await button(p, 'Add hero').click();
  for (const hero of classes) {
    const option = button(p, hero.name);
    assert.equal(await option.innerText(), hero.name, 'Show each class name alongside its portrait.');
    await option.click();
    await p.getByRole('heading', { name: hero.name, exact: true }).waitFor();
  }
  await measure('Recruit a hero');
  const complexion = p.getByLabel('Skin', { exact: true });
  await complexion.fill('#653647');
  await button(p, classes.at(-1)!.name).click();
  assert.equal(await complexion.inputValue(), '#653647');
  await button(p, classes[0].name).click();
  await button(p, classes.at(-1)!.name).click();
  assert.equal(await complexion.inputValue(), '#653647');
  await button(p, 'Reset look').click();
  await p.getByRole('dialog', { name: 'Reset appearance?' }).waitFor();
  await p.keyboard.press('Escape');
  assert.equal(await complexion.inputValue(), '#653647');
  await button(p, 'Back').click();
  await p.locator('.campnav').waitFor();
  assert.equal(await p.getByRole('button', { name: 'Play', exact: true }).count(), 1);
  assert.equal(await button(p, 'Headquarters').count(), 0);
  await button(p, 'Play').getByText('Enter Headquarters', { exact: true }).waitFor();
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
    if (name === 'Play') {
      await p.getByRole('heading', { name: 'Headquarters', exact: true }).waitFor();
      await p.locator('.scrim.busy:visible').first().waitFor({ state: 'hidden' });
      await shot(p, 'headquarters');
      // Enter normally readies the hero. An explicitly focused courtyard action wins.
      await button(p, 'World map').press('Enter');
    }
    await p.locator('header').waitFor();
    const screen = name === 'Play' ? 'World map' : name;
    await measure(screen);
    await shot(p, screen.replace(/\W+/g, '-').toLowerCase(), 300);
    if (name === 'Field guide') {
      await button(p, 'Remap controls').click();
      await p.getByRole('searchbox', { name: 'Find action' }).waitFor();
      await button(p, 'Back').click();
    }
    if (name === 'Codex') {
      await p
        .getByRole('group', { name: 'Codex category' })
        .getByRole('button', { name: 'Defenses · ' })
        .click();
      const search = p.getByLabel('Search names, sources or maps');
      for (const [item, choice] of [
        ['Iron wall', 'V · Extend · Rapid pulse'],
        ['Ceiling volley', 'V · Multishot · Lightning'],
        ['Spike trench', 'V · Piercing · Boss hunter'],
      ]) {
        await search.fill(item);
        await p.locator('.journal .buildItem').filter({ hasText: item }).first().click();
        const reveal = button(p, 'Preview model');
        if (await reveal.isVisible()) await reveal.click();
        const selector = p.getByLabel('Model variant');
        await selector.selectOption({ label: choice });
        assert.equal(await selector.locator('option').count(), 14);
        await measure(item);
        await button(p, 'Replay activation').click();
        await shot(p, 'codex-' + item.split(' ')[0].toLowerCase(), 135);
      }
    }
    if (name === 'Play') {
      await p.getByText('Keep pickups', { exact: true }).waitFor();
      assert.match(await p.locator('.sceneCard .kicker').innerText(), /96 m across/i);
      const challenge = p.getByLabel('Difficulty', { exact: true });
      const health = (n: string) => p.getByText('Heartstone · ' + n + ' HP', { exact: true }).waitFor();
      const opening = (n: number) => p.getByText('Wave 1 · ' + n + ' troops', { exact: true }).waitFor();
      await health('1,200');
      await opening(147);
      await challenge.selectOption('5');
      await health('600');
      await opening(319);
      await shot(p, 'heartstone-apocalypse');
      await challenge.selectOption('6');
      await health('540');
      await opening(368);
      await challenge.selectOption('0');
      await health('1,200');
      await button(p, 'Scout map').click();
      const gate = p.getByLabel('Trace gate');
      await gate.waitFor();
      for (const [i, region] of maps.entries()) {
        await measure('Scouting ' + region.name);
        assert.equal(await button(p, 'Start mission').isVisible(), i === 0, region.name);
        assert.equal(await button(p, 'Go to Campaign').isVisible(), i !== 0, region.name);
        assert.equal(await gate.inputValue(), '-1');
        assert.equal(await gate.locator('option').count(), region.gates + 1, region.name);
        if (!i) await shot(p, 'scout-map');
        await p.locator('.worldPins button').nth(1).click();
        assert.equal(await gate.inputValue(), '1', region.name);
        await p
          .locator('.scoutLine')
          .getByText(/m → Heartstone/)
          .waitFor();
        if (!i || i === 6 || i === 9) await shot(p, 'scout-trace-' + i);
        const lever = button(p, 'Preview console 1');
        const original = await lever.getAttribute('aria-pressed');
        assert.equal(original, i === 9 ? 'true' : 'false');
        if (i === 0) await gate.selectOption('0');
        if (i === 9) await gate.selectOption('4');
        const route = () => p.locator('.scoutLine small').innerText();
        const initial = await route();
        await lever.click();
        assert.notEqual(await lever.getAttribute('aria-pressed'), original);
        if (i === 0 || i === 9) assert.notEqual(await route(), initial);
        if (i === 9) {
          await button(p, 'Preview console 2').click();
          assert.equal(await route(), initial);
        }
        await button(p, 'Next map').click();
      }
      await button(p, 'Survival').click();
      await p.getByText('Survival enemies pursue you').waitFor();
      assert.equal(await p.getByText(/Heartstone · [0-9,]+ HP/).count(), 0);
      await shot(p, 'scout-survival');
      await button(p, 'All regions').click();
      assert.equal(await p.locator('.facts [title="Heartstones"]').count(), 0);
      assert.equal(await button(p, 'Start mission').count(), 0);
      await button(p, 'Go to Campaign').click();
      await button(p, 'Start mission').waitFor();
      // This date rotates to Expedition. Test only the preview, without entering a live mission.
      await p.clock.setFixedTime(new Date('2026-12-31T12:00:00Z'));
      await button(p, 'Daily challenge').click();
      await p.getByRole('heading', { name: 'Today · Expedition' }).waitFor();
      await p.getByText('Loot at risk', { exact: true }).waitFor();
      await p.locator('.facts').getByText(modes[3].duration).waitFor();
      await button(p, 'Indoor siege').click();
      const rooms = p.getByLabel('Indoor map');
      assert.equal(await rooms.locator('option').count(), indoorMaps.length);
      for (const [id, room] of indoorMaps.entries()) {
        await rooms.selectOption(String(id));
        await p.getByRole('heading', { name: room.name, exact: true }).waitFor();
        await p.getByText(room.briefing, { exact: true }).waitFor();
        await measure(room.name);
        await button(p, 'Start mission').waitFor();
        assert.equal(await p.locator('.sceneCard .interiors').count(), 1);
        assert.equal(await gate.locator('option').count(), room.gates + 1);
        await p.locator('.scoutLine').getByText('Choose a gate to trace its route').waitFor();
        await gate.selectOption(String(room.gates - 1));
        await button(p, 'Preview console 1').click();
        assert.equal(await button(p, 'Preview console 1').getAttribute('aria-pressed'), 'true');
        await shot(p, 'indoor-' + id);
      }
      await button(p, 'Next map').click();
      assert.equal(await rooms.inputValue(), '0');
      await button(p, 'Campaign').click();
      await button(p, 'Scout map').waitFor();
      await button(p, 'Find map').click();
      await p.getByPlaceholder('Map, boss, loot…').fill('castle');
      await button(p, indoorMaps[0].name).click();
      assert.equal(await rooms.inputValue(), '0');
      await button(p, 'Start mission').waitFor();
    }
    await button(p, 'Back').click();
    if (name === 'Play') {
      await button(p, 'Menu').click();
      await button(p, 'Return to camp').click();
    }
    await p.locator('.campnav').waitFor();
  }
  await button(p, 'Codex').click();
  await p.getByRole('group', { name: 'Codex category' }).getByRole('button', { name: 'Maps · ' }).click();
  await p.getByLabel('Search names, sources or maps').fill(indoorMaps[3].name);
  await button(p, indoorMaps[3].name).click();
  await p.getByRole('heading', { name: indoorMaps[3].name, exact: true }).waitFor();
  assert.equal(await p.getByLabel('Indoor map').inputValue(), '3');
  // Camp shortcuts can preview a destination. They still start the player in Headquarters.
  assert.equal(await button(p, 'Start mission').count(), 0);
  await p.getByLabel('Difficulty', { exact: true }).selectOption('2');
  await button(p, 'Enter Headquarters').click();
  await p.getByRole('heading', { name: 'Headquarters', exact: true }).waitFor();
  await button(p, 'World map').click();
  await button(p, 'Start mission').waitFor();
  assert.equal(await p.getByLabel('Indoor map').inputValue(), '3');
  assert.equal(await p.getByLabel('Difficulty', { exact: true }).inputValue(), '2');
  assert.deepEqual(faults, []);
} catch (e) {
  console.error((await p.locator('body').innerText()).slice(0, 260));
  await p.screenshot({ path: out + '/error.png' });
  throw e;
} finally {
  await browser.close();
}
