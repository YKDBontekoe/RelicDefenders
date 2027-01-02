import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { lootSound } from '../../play/sound';
import { settings } from '../../settings';
import { galleryPage, revealPlan } from './lootPlan';

// Coming back to the same report shows its loot at once.
let lastLoot = '';

/** Turn over settled loot once per run, starting when its column is on screen. */
export function useLootReveal(run: string, settled: boolean, cores: number, tiers: number[]) {
  const panel = useRef<HTMLElement>(null);
  const [unseen] = useState(() => lastLoot !== run);
  const [fresh, setFresh] = useState(unseen);
  const [shown, show] = useState(0);
  const key = tiers.slice(0, galleryPage).join();
  const plan = useMemo(() => revealPlan(cores, key ? key.split(',').map(Number) : []), [cores, key]);
  const active = fresh && settled && plan.at.length > 0 && !settings.value.reducedMotion;
  const finish = useCallback(() => {
    lastLoot = run;
    setFresh(false);
  }, [run]);
  useLayoutEffect(() => {
    const node = panel.current;
    if (!active || !node) return;
    const timers: number[] = [];
    const gear = key ? key.split(',').map(Number).reverse() : [];
    function start() {
      lastLoot = run;
      for (const [i, at] of plan.at.entries()) {
        const turn = () => {
          show(i + 1);
          lootSound(gear[i - cores], i === plan.at.length - 1);
        };
        timers.push(window.setTimeout(turn, at));
      }
      timers.push(window.setTimeout(finish, plan.end));
    }
    // Phones keep the loot behind its own tab. Leaving part way through settles it.
    const watcher = new IntersectionObserver((entries) => {
      const visible = entries[entries.length - 1].isIntersecting;
      if (visible && !timers.length) start();
      else if (!visible && timers.length) finish();
    });
    watcher.observe(node);
    return () => {
      watcher.disconnect();
      for (const id of timers) window.clearTimeout(id);
    };
  }, [active, plan, key, cores, run, finish]);
  const gearShown = Math.max(0, shown - cores);
  return { panel, active, shown, gearShown, finish, played: unseen && !fresh };
}
