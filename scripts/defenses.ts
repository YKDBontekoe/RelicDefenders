/** Bake the defense drawings into the atlas used by the build bar, tactical map and Codex. */
import { defenseIcons } from './defenseArt';
import { bakeIcons } from './iconShapes';

await bakeIcons(process.argv[2] ?? 'apps/client/public/art/defenses.webp', 4, defenseIcons);
