import { abilities, indoorSiege } from '../../../packages/content';
import type { GearFinish } from '../../../packages/progression';
import { residentPortraits } from '../play/emblems';
import { equipmentGrid, equipmentSheet } from './equipmentArt';

const iconMaps = {
  heroes: [3, 2],
  residents: [4, 3],
  equipment: [equipmentGrid, equipmentGrid],
  pets: [5, 3],
  abilities: [5, 6],
  techniques: [5, 3],
  powers: [5, 2],
  defenses: [4, 6],
  lands: [2, 5],
  interiors: [2, 2],
};
export function RegionArt({ map, mode, size }: { map: number; mode: number; size?: number }) {
  return <Art sheet={mode === indoorSiege ? 'interiors' : 'lands'} n={map} size={size} />;
}
export function Art({
  sheet,
  n,
  finish,
  size,
  title,
  class: cls = '',
}: {
  sheet: keyof typeof iconMaps;
  finish?: GearFinish;
  n: number;
  size?: number;
  title?: string;
  class?: string;
}) {
  const [x, y] = iconMaps[sheet];
  const portrait = sheet === 'residents' ? residentPortraits.get(n) : undefined;
  if (sheet === 'abilities') n = abilities[n].icon;
  const image = {
    backgroundImage: 'url(/art/' + (sheet === 'equipment' ? equipmentSheet(finish) : sheet + '.webp') + ')',
    backgroundSize: x * 100 + '% ' + y * 100 + '%',
    backgroundPosition: `${((n % x) / (x - 1)) * 100}% ${(Math.floor(n / x) / (y - 1)) * 100}%`,
  };
  // Region cards have different aspect ratios. Crop the selected cell inside a
  // cover-sized frame so resizing a panel can never expose its neighboring cell.
  const cover = sheet === 'lands' || sheet === 'interiors';
  return (
    <span
      role={title ? 'img' : undefined}
      aria-label={title}
      title={title}
      class={'art ' + sheet + (sheet === 'interiors' ? ' lands ' : ' ') + cls}
      style={{
        width: size ? size + 'px' : undefined,
        height: size ? size + 'px' : undefined,
        ...(portrait
          ? { backgroundImage: 'url(' + portrait.src + ')', backgroundSize: 'cover' }
          : cover
            ? {}
            : image),
      }}
    >
      {cover && <i style={image} />}
    </span>
  );
}
