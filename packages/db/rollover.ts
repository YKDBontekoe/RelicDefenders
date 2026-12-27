import { withStore } from './cli';
const [current, next] = process.argv.slice(2);
if (!current || !next) throw new Error('Provide the current and next season names explicitly.');
await withStore(async (store) => console.log('Players transferred', await store.rollover(current, next)));
