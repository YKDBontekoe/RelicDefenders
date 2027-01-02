import { elements } from '../../../packages/content';
import { runeTypes } from '../../../packages/progression';

export const runeColor = (kind: number) =>
  runeTypes[kind].element
    ? elements[runeTypes[kind].element].color
    : ['#e8c67d', '#b799e7', '#82ede2'][kind % 3];
