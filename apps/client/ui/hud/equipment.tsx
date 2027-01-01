import type { Player } from '../../../../packages/sim/types';
import { classes, weapons } from '../../../../packages/content';
import { send } from '../../net';
import { Art, timer, Bar, Button, fmt } from '../common';
import { key, padActive, settings } from '../../settings';
import { heroKeys, building, capture, toggleMap, slot } from '../../play/controls';
import { Diamond, Heart, Zap, MousePointer2 } from 'lucide-preact';
import { lowHealth } from '../../play/ally';
import { levelUp } from '../../play/levelUps';
import type { PlayerView } from './status';
import { captured, go } from '../../store';
import { AbilityTray, Supplies } from '../tactical';
import { touchUI } from '../../play/touchViewport';
import { PrestigeMark } from '../insignia';
import { TouchReload } from '../touch';
import { MoveHud } from '../techniques';
import { PowerHud } from '../powers';

function HeroHud({ s, p }: PlayerView) {
  const h = p.deck[p.active],
    cls = classes[h.classId];
  return (
    <div class="heroHud">
      <div class="deckMini row">
        {p.deck.map((hero, i) => (
          <button
            title={hero.name}
            onClick={() => send({ type: 'switch', slot: i })}
            aria-pressed={p.active === i}
          >
            <Art sheet="heroes" n={hero.classId} />
            <kbd>{key(heroKeys[i])}</kbd>
          </button>
        ))}
        {p.swap > 0 && <small>{timer(p.swap / 30)}</small>}
      </div>
      <PowerHud s={s} />
      <div class="heroBar glass" key={h.id}>
        <div class="row between">
          <PrestigeMark rank={h.prestige} />
          <h3>{h.name}</h3>
          <span class="heroLevel" data-raised={levelUp.value?.hero === h.id || undefined}>
            Lv. {h.level}
          </span>
          <span class="grow" />
          <b class="dodges" title="Dodges">
            {[0, 1].map((i) => (
              <Diamond fill={p.dodges > i ? 'currentColor' : 'none'} />
            ))}
          </b>
        </div>
        <div class={lowHealth(h) ? 'vital urgent' : 'vital'}>
          <Heart />
          <Bar val={h.hp} max={h.maxHp} color="hp" />
          <span>
            {fmt(h.hp)} <small>/ {fmt(h.maxHp)}</small>
          </span>
        </div>
        <div class="vital power" title={cls.resource}>
          <Zap />
          <Bar val={h.resource} />
          <span>
            {Math.floor(h.resource)} <small>{cls.resource}</small>
          </span>
        </div>
      </div>
    </div>
  );
}

function equippedWeapon(hero: Player['deck'][number]) {
  const slot = hero.weapon;
  return {
    gun: weapons[hero.weapons[slot]],
    finish: hero.finishes?.[slot],
    ammo: hero.ammo[slot],
    capacity: hero.capacity[slot],
  };
}

const canCapture = (p: PlayerView['p']) => !captured.value && !padActive.value && p.state === 'alive';
export function EquipmentHud({ s, p }: PlayerView) {
  if (s.phase === 'postmatch')
    return (
      <>
        <HeroHud s={s} p={p} />
        {!touchUI.value && (
          <div class="abilitiesWrap">
            <div class="keytip row center">
              <Button onClick={toggleMap}>
                <kbd>{key('map')}</kbd>Find loot
              </Button>
              <Button accent="teal" onClick={() => go('inventory')}>
                <kbd>{key('inventory')}</kbd>Inventory
              </Button>
            </div>
          </div>
        )}
      </>
    );
  const h = p.deck[p.active],
    { gun, finish, ammo, capacity } = equippedWeapon(h),
    low = !!capacity && ammo <= Math.ceil(capacity / 5),
    weaponsOnly = (s.activity ?? s.config.mode) === 1;
  const b = building.value,
    free = canCapture(p);
  return (
    <>
      <HeroHud s={s} p={p} />
      <div class="abilitiesWrap">
        <div class="keytip row center">
          {free && (
            <button class="capture" onClick={() => void capture()}>
              <MousePointer2 />
              Click to aim
            </button>
          )}
          {settings.value.hints && (
            <>
              <button onClick={toggleMap}>
                <kbd>{key('map')}</kbd>Tactical map
              </button>
              {!free && (
                <span>
                  <kbd>{key('wheel')}</kbd> Menu
                </span>
              )}
            </>
          )}
        </div>
        {weaponsOnly ? (
          <div class="glass survivalHint">Survival · Weapons only</div>
        ) : (
          <AbilityTray player={p} />
        )}
      </div>
      <div class="weaponHud glass">
        {!weaponsOnly && !s.frontier && <Supplies s={s} p={p} />}
        <button
          class={'gun' + (low ? ' low' : '')}
          aria-label={touchUI.value ? 'Switch weapon · ' + gun.name : undefined}
          title={gun.alternate}
          disabled={b}
          onClick={() => slot(h.weapon ? 0 : 1)}
        >
          <Art sheet="equipment" n={gun.icon} finish={finish} />
          <div class="grow">
            <h3>{gun.name}</h3>
            <small>
              {h.reload ? (
                'Reloading'
              ) : low ? (
                <>
                  <kbd>{key('reload')}</kbd> Reload
                </>
              ) : (
                <>
                  {gun.alternate} · {key('alt')}
                </>
              )}
            </small>
          </div>
          <b class={low && !h.reload ? 'warn' : ''}>
            {h.reload ? (Math.ceil(h.reload / 3) / 10).toFixed(1) + 's' : capacity ? ammo : '∞'}
          </b>
          {!!capacity && !h.reload && (
            <span class="magazine" title="Magazine capacity">
              / {capacity}
            </span>
          )}
        </button>
        {touchUI.value && !b && !!capacity && <TouchReload />}
        <MoveHud p={p} />
      </div>
    </>
  );
}
