import { Gem, ShieldHalf } from 'lucide-preact';
import { coreCharge, coreGrade, coreGrades, defenses, topGrade, twists } from '../../../../packages/content';
import type { Player, Snapshot, Tower } from '../../../../packages/sim/types';
import { send } from '../../net';
import { ask, pocket } from '../../store';
import { Bar, Button } from '../common';
import { gradeTint, TwistGlyph } from '../cores/art';
import './core.css';

/** Confirm before taking a core out for good. */
export function askToSeal(t: Tower) {
  const name = coreGrades[coreGrade(t.core ?? 0) - 1];
  ask(
    'Seal this ' + name + ' core?',
    'It leaves the ' + defenses[t.kind].name + ' and is yours to keep. It will not grow any further.',
    'Seal ' + name + ' core',
    () => send({ type: 'sealCore' }),
  );
}
/** Charge of a working core with the grade it is heading for. */
export function CoreCharge({ t, difficulty }: { t: Tower; difficulty: number }) {
  const charge = t.core ?? 0;
  const grade = coreGrade(charge);
  const top = grade >= topGrade(difficulty);
  const from = coreCharge[grade - 1],
    to = coreCharge[grade] ?? 100;
  return (
    <div class="coreCharge" style={{ '--grade': gradeTint[grade - 1] }}>
      <div class="row between">
        <b>
          {t.twist !== undefined && <TwistGlyph id={t.twist} />} {coreGrades[grade - 1]} core
        </b>
        <small>{top ? 'As bright as it gets here' : 'Next · ' + coreGrades[grade]}</small>
      </div>
      <Bar val={top ? 1 : charge - from} max={top ? 1 : to - from} color="grade" />
    </div>
  );
}
/** One line per state of the player's core: on the ground, in hand or at work in a defense. */
export function CoreStatus({ s, p }: { s: Snapshot; p: Player }) {
  const held = pocket.value?.core;
  const t = s.towers.find((t) => t.owner === p.id && t.core !== undefined);
  if (t)
    return (
      <div class="coreStatus glass">
        <CoreCharge t={t} difficulty={s.config.difficulty} />
        <div class="row tight coreHost">
          <ShieldHalf />
          <span>
            {defenses[t.kind].name}
            {t.twist !== undefined && ' · ' + twists[t.twist].name}
          </span>
          <Bar val={t.hp} max={t.maxHp} />
        </div>
        {s.phase === 'prep' && (
          <Button accent="gold" onClick={() => askToSeal(t)}>
            <Gem /> Seal <span>it now</span>
          </Button>
        )}
      </div>
    );
  if (!held) return null;
  const name = defenses[held.kind].name;
  const built = s.towers.some((t) => t.owner === p.id && t.kind === held.kind && !t.temporary);
  return (
    <div class="coreStatus glass" style={{ '--grade': gradeTint[coreGrade(held.charge) - 1] }}>
      <b class="coreFound">
        <Gem /> {held.twist === undefined ? 'Sealed' : coreGrades[coreGrade(held.charge) - 1]} {name} core
      </b>
      <small>
        {held.at
          ? 'It dropped ' +
            Math.round(Math.hypot(held.at.x - p.x, held.at.z - p.z)) +
            ' m away. Walk over it.'
          : built
            ? 'Slot it into one of your ' + name + 's to wake it.'
            : 'Build a ' + name + ' and slot it in.'}
      </small>
    </div>
  );
}
