/** Bake the pet drawings into the atlas used by the hotbar, companions and Codex. */
import { petIcons } from './petArt';
import { bakeIcons } from './iconShapes';

await bakeIcons(process.argv[2] ?? 'apps/client/public/art/pets.webp', 5, petIcons);
