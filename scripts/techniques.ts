/** Bake the mastery move drawings into the atlas used by the hotbar, skill tree and Codex. */
import { bakeIcons } from './iconShapes';
import { techniqueIcons } from './techniqueArt';

await bakeIcons(process.argv[2] ?? 'apps/client/public/art/techniques.webp', 5, techniqueIcons);
