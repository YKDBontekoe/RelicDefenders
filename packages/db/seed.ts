import { validateContent } from '../content';
import { validateProgression } from '../progression/verify';
import { withStore } from './cli';
validateContent();
validateProgression();
await withStore(async (store) =>
  console.log(
    'Seed complete. Eternal and seasonal realms ready. First login creates the player. Active season',
    await store.season(),
  ),
);
