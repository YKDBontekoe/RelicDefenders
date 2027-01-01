/** Bake the boss power drawings into the atlas used on items, the battle display and the Codex. */
import { bakeIcons } from './iconShapes';
import { powerIcons } from './powerArt';

await bakeIcons(process.argv[2] ?? 'apps/client/public/art/powers.webp', 5, powerIcons);
