import './levelUp.css';
import { levelUp } from '../../play/levelUps';
import { Art } from '../common';

const rays = Array.from({ length: 24 }, (_, i) => {
  const reach = i % 2 ? 76 : 92;
  return `M-2.6-58 0-${reach} 2.6-58Z`;
});
/** Brass medallion with turning rays behind the new level. */
function Medallion({ from, to }: { from: number; to: number }) {
  return (
    <div class="levelMedal" aria-hidden="true">
      <svg viewBox="-100 -100 200 200">
        <g class="levelRays">
          {rays.map((d, i) => (
            <path d={d} transform={`rotate(${i * 15})`} />
          ))}
        </g>
        <circle class="levelWave" r="60" />
        <g class="levelWings">
          {[1, -1].map((side) => (
            <path
              transform={`scale(${side} 1)`}
              d="M50 30C78 30 96 12 99-20 88-9 80-6 70-7 80-15 84-24 84-37 74-26 66-22 55-22Z"
            />
          ))}
        </g>
        <circle class="levelRim" r="56" />
        <circle class="levelFace" r="49" />
        <circle class="levelTrack" r="44" pathLength="1" />
        <path class="levelGem" d="M0-70 9-57 0-44-9-57Z" />
      </svg>
      <b class="levelOld">{from}</b>
      <b class="levelNew">{to}</b>
    </div>
  );
}

/** The player's own hero reached a new level. It never takes input, so the fight goes on behind it. */
export function LevelUpBanner() {
  const news = levelUp.value;
  if (!news) return null;
  const { key, name, from, to, points, grand, others } = news;
  return (
    <div class="levelUp" key={key} data-grand={grand || undefined} role="status">
      <Medallion from={from} to={to} />
      <div class="levelText">
        <small>{to === 100 ? 'Highest level' : 'Level up'}</small>
        <h2>
          {name} reached level {to}
        </h2>
        <p>
          +{points} skill {points === 1 ? 'point' : 'points'}
        </p>
        {others.length > 0 && (
          <div class="levelDeck">
            {others.map((h) => (
              <span title={h.name} aria-label={h.name + ' reached level ' + h.to}>
                <Art sheet="heroes" n={h.classId} />
                Lv. {h.to}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
