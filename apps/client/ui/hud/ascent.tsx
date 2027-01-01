import { crest } from '../../play/crests';
import { herald } from '../../play/herald';
import { PrestigeMark } from '../insignia';

/** The whole party sees a member reach a new prestige rank. */
export function AscentBanner() {
  const news = herald.value;
  if (!news) return null;
  const { name, hero, rank } = news;
  return (
    <div class="ascentBanner" key={hero + rank} role="status" style={{ '--crest': crest(rank).color }}>
      <PrestigeMark rank={rank} plain />
      <small>{crest(rank).name}</small>
      <h2>
        {name} reached prestige {rank}
      </h2>
      <p>{hero} starts again from level 1</p>
    </div>
  );
}
