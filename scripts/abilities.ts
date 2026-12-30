/** Bake the ability drawings into the atlas used by the hotbar, skill tree and camp. */
import { abilityIcons } from './abilityArt';
import { bakeIcons } from './iconShapes';

await bakeIcons(process.argv[2] ?? 'apps/client/public/art/abilities.webp', 5, abilityIcons);
