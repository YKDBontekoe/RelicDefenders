import { withStore } from './cli';
await withStore(async (store) => console.log('Game tables ready. Active season', await store.season()));
