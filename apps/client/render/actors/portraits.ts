import { SpeciesId } from '../../../../packages/progression/catalog';
import type { Appearance } from '../../../../packages/progression/types';
import { defaultAppearance } from '../../../../packages/progression/catalog';
import { npcs } from '../../../../packages/content';

/** Service personnel use original costumes. These dimensions also determine
 * the eye-line and field of view of their conversation camera. */
export interface CastMember {
  id: number;
  height: number;
  width: number;
  depth: number;
  head: number;
  appearance: Appearance;
}
function member(
  id: number,
  species: number,
  body: number,
  face: number,
  hair: number,
  skin: string,
  hairColor: string,
  eyes: string,
  height: number,
  width: number,
  trim = '#edbc71',
  mark = 0,
): CastMember {
  const dwarf = species === SpeciesId.Dwarf;
  return {
    id,
    height,
    width,
    depth: dwarf ? 1.07 : 1,
    head: dwarf ? 1.219 : species === SpeciesId.Beastfolk ? 1.077 : body === 2 ? 1.056 : 1.027,
    appearance: {
      ...defaultAppearance(npcs[id].classId),
      skin,
      hairColor,
      eyes,
      body,
      hair,
      species,
      face,
      trim,
      dye: npcs[id].color,
      mark,
    },
  };
}
export const staff = [
  member(0, 0, 1, 12, 7, '#87492e', '#d2d3cc', '#8bb1ae', 1.043, 1.016),
  member(1, 2, 2, 9, 2, '#b36b46', '#ab4121', '#78a8c1', 0.852, 1.291, '#e49c5a', 2),
  member(2, 1, 1, 8, 3, '#c78d65', '#e6e2fc', '#73bee0', 1.016, 0.944),
  member(3, 4, 0, 5, 0, '#614976', '#211735', '#70fbff', 1.087, 0.959, '#efa964'),
  member(4, 3, 2, 7, 1, '#d58b39', '#322632', '#a8f273', 1.106, 1.17, '#bd8e53', 1),
  member(5, 0, 1, 1, 4, '#e5a377', '#ad351d', '#489e6f', 0.968, 0.957, '#ecc267'),
  member(6, 2, 2, 9, 2, '#884830', '#eee0cd', '#754735', 0.811, 1.249),
  member(7, 0, 1, 7, 6, '#bb7b55', '#271d25', '#4c7a8e', 1.064, 1.054, '#d1a96e', 2),
  member(8, 1, 0, 4, 3, '#edc3ab', '#123849', '#62dcf0', 1.091, 0.967, '#ecc279', 3),
  member(9, 0, 1, 6, 1, '#9b5738', '#642a26', '#946136', 1.008, 1.027),
  member(10, 4, 2, 3, 0, '#75462c', '#2c352a', '#8afbbe', 0.981, 1.238, '#db9247'),
  member(11, 3, 1, 1, 6, '#9494a7', '#302533', '#8eecd6', 0.941, 0.972, '#ef9534', 1),
  member(12, 0, 0, 4, 0, '#4d344d', '#24162f', '#ca74ff', 1.064, 1.078, '#bf8656', 3),
  member(13, 1, 0, 9, 6, '#a86949', '#dbcbb1', '#79ddbe', 1.034, 0.974, '#e4ac52', 1),
];
export const staffFloor = 0.088;
export function eyeHeight(id: number) {
  return staffFloor + 1.648 * (staff[id]?.height ?? 1);
}
