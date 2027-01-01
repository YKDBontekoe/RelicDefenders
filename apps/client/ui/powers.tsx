import { maps, powers } from '../../../packages/content';
import type { Gear } from '../../../packages/progression';
import type { Snapshot } from '../../../packages/sim/types';
import { signatureDrop } from '../play/signatures';
import { levelUp } from '../play/levelUps';
import { pocket } from '../store';
import { Art } from './art';
import './powers.css';

const powerOf = (id: number) => powers[id];
const works = {
  weapon: 'Works while this weapon is in hand',
  defense: 'Works at the defense that holds this relic',
  worn: 'Works while worn',
};

/** What a boss item does in battle, for item cards, the Codex and the world map. */
export function PowerInfo({ boss, brief }: { boss: number; brief?: boolean }) {
  const power = powerOf(boss);
  if (!power) return null;
  return (
    <div class="powerInfo">
      <Art sheet="powers" n={boss} />
      <div>
        <b>{power.name}</b>
        <p>{power.description}</p>
        {!brief && <small>{works[power.source]}</small>}
      </div>
    </div>
  );
}
export const GearPower = ({ gear }: { gear: Pick<Gear, 'unique'> }) => <PowerInfo boss={gear.unique} />;
/** One line for the pickup card, which needs its room for the comparison. */
export function PowerName({ gear }: { gear: Pick<Gear, 'unique'> }) {
  const power = powerOf(gear.unique);
  if (!power) return null;
  return (
    <div class="powerInfo powerName" title={power.description}>
      <Art sheet="powers" n={gear.unique} />
      <b>{power.name}</b>
    </div>
  );
}

/** The powers of the hero in play: what is ready, what is resting and what is stored up. */
export function PowerHud({ s }: { s: Snapshot }) {
  const list = pocket.value?.powers;
  if (!list?.length) return null;
  return (
    <div class="powerHud" role="group" aria-label="Boss powers">
      {list.map(({ id, ready, stacks }) => {
        const power = powerOf(id);
        const rest = Math.max(0, ready - s.tick) / 30;
        // The short gap between two embers or stars is not worth a countdown.
        const resting = rest > 0 && !power.stacks;
        const full = !!power.stacks && stacks === power.stacks;
        return (
          <span
            key={id}
            class={'powerChip' + (resting ? ' resting' : '') + (full ? ' full' : '')}
            title={power.name + '. ' + power.description}
            role="img"
            aria-label={power.name + (resting ? ', ready in ' + Math.ceil(rest) + ' seconds' : ', ready')}
          >
            <Art sheet="powers" n={id} />
            {resting && <b>{Math.ceil(rest)}</b>}
            {!!power.stacks && !!stacks && <em>{stacks}</em>}
          </span>
        );
      })}
    </div>
  );
}

/** A boss left its own item behind. Only its finder sees this. */
export function SignatureReveal({ s }: { s: Snapshot }) {
  const drop = signatureDrop.value;
  if (!drop || s.relic || levelUp.value) return null;
  const power = powerOf(drop.boss);
  return (
    <div class="relicReveal powerReveal" key={drop.id} role="status">
      <span class="coreArt">
        <Art sheet="powers" n={drop.boss} />
      </span>
      <small>{maps[drop.boss].boss} dropped</small>
      <h2>{drop.name}</h2>
      <b>{power.name}</b>
      <p>{power.description}</p>
    </div>
  );
}
