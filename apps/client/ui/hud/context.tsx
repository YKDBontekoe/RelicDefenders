import { RelicReveal } from './relic';
import { SignatureReveal } from '../powers';
import { signatureDrop } from '../../play/signatures';
import type { Snapshot, Player } from '../../../../packages/sim/types';
import { building, decor, training, locked, practicingUntil, ready } from '../../play/controls';
import { mapView, chatOpen } from '../../store';
import { levelUp } from '../../play/levelUps';
import { touchAim } from '../../play/touchControls';
import { settings, key } from '../../settings';
import { maps } from '../../../../packages/content';
import { type PlayerView, MissionStatus, TopHud } from './status';
import { Tactical, BuildCard } from '../tactical';
import { Courtyard, Training } from './courtyard';
import { EquipmentHud } from './equipment';

export function isExploring(s: Snapshot, p: Player) {
  const hq = s.phase === 'fortress',
    b = building.value,
    map = mapView.value;
  return (
    hq &&
    !map &&
    !b &&
    !decor.value &&
    !training.value &&
    !touchAim.value &&
    locked.value == null &&
    p.state === 'alive' &&
    practicingUntil.value < s.tick
  );
}
export function entranceBoss(s: Snapshot, p: Player) {
  const map = mapView.value,
    b = building.value,
    alive = p.state === 'alive',
    opts = settings.value;
  if (map || b || chatOpen.value || !alive || s.bossIntro <= 0 || opts.fixed || opts.reducedMotion)
    return undefined;
  return s.enemies.find((e) => e.boss >= 0);
}
export function Entrance({ id }: { id: number }) {
  const enemy = maps[id];
  return (
    <div class="entrance" role="region" aria-label="Boss entrance">
      <div class="opponent">
        <h1>{enemy.boss}</h1>
        <span>{enemy.counter}</span>
      </div>
      <button onClick={ready}>
        <kbd>{key('ready')}</kbd> Skip entrance
      </button>
    </div>
  );
}
export type Context = PlayerView & { exploring: boolean };
export function MainHud({ s, p, exploring }: Context) {
  const hq = s.phase === 'fortress',
    b = building.value,
    map = mapView.value;
  return (
    <>
      {map ? (
        <Tactical s={s} p={p}>
          <MissionStatus s={s} p={p} />
        </Tactical>
      ) : exploring ? (
        <Courtyard s={s} p={p} />
      ) : (
        <>
          <TopHud s={s} p={p} />
          {hq && training.value && <Training s={s} p={p} />}
          <RelicReveal s={s} p={p} />
          <SignatureReveal s={s} />
          {s.notice &&
            !s.relic &&
            !levelUp.value &&
            !signatureDrop.value &&
            !s.enemies.some((e) => e.boss === s.noticeBoss) && (
              <div class="notice glass" key={s.notice} role="status">
                {s.notice}
              </div>
            )}
          {(b || decor.value) && <BuildCard s={s} p={p} />}
          <EquipmentHud s={s} p={p} />
        </>
      )}
    </>
  );
}
