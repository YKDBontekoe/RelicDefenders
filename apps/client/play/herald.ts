import { effect, signal } from '@preact/signals';
import type { Snapshot } from '../../../packages/sim/types';
import { ascents, type Ascent } from './ascents';
import { page, profile, snap, toast } from '../store';
import { prestigeSound } from './sound';

/** The latest ascent of a party member, while its banner shows. */
export const herald = signal<Ascent | undefined>(undefined);
const shownMs = 6500;

/** Tell the party. The player who prestiged has a ceremony instead. */
export function setupHerald() {
  let past: Snapshot | undefined;
  let timer = 0;
  effect(() => {
    const s = snap.value,
      old = past;
    past = s;
    const news = ascents(old, s).findLast((v) => v.player !== profile.peek()?.id);
    if (!news) return;
    prestigeSound(false);
    if (page.peek() !== 'play') toast(news.name + '’s ' + news.hero + ' reached prestige ' + news.rank);
    window.clearTimeout(timer);
    herald.value = news;
    timer = window.setTimeout(() => (herald.value = undefined), shownMs);
  });
}
