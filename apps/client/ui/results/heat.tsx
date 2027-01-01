import type { TargetedPointerEvent } from 'preact';
import { useLayoutEffect, useMemo, useState } from 'preact/hooks';
import { Crosshair, EyeOff } from 'lucide-preact';
import { densityColors } from '../../render/world/killDensity';
import { graphics } from '../../store';
import { fmt } from '../common';

const count = (n: number) => fmt(n) + (n === 1 ? ' kill' : ' kills');
const gradient = 'linear-gradient(90deg,' + densityColors.join(',') + ')';

export function HeatLegend({ peak, shown, toggle }: { peak: number; shown: boolean; toggle: () => void }) {
  const hint = !peak
    ? 'No kills in this region'
    : shown
      ? 'Hide kill density · Peak ' + count(peak) + ' per area. Point at a glow to inspect it.'
      : 'Show kill density';
  return (
    <button
      class="heat"
      aria-label="Kill density"
      aria-description={hint}
      title={hint}
      aria-pressed={peak > 0 && shown}
      disabled={!peak}
      onClick={toggle}
    >
      <span>Kill density</span>
      {peak > 0 && (peak > 1 || !shown) && <span class="rdShort">Kills</span>}
      {!peak ? (
        <strong>No kills</strong>
      ) : !shown ? (
        <strong>
          <EyeOff /> Off
        </strong>
      ) : peak === 1 ? (
        <strong>
          <i style={{ background: densityColors[0] }} />1 kill
        </strong>
      ) : (
        <strong>
          1<i style={{ background: gradient }} />
          {fmt(peak)}
        </strong>
      )}
    </button>
  );
}

type Probe = { cell: number; x: number; y: number };
type Pointer = TargetedPointerEvent<HTMLDivElement>;

/** One keyboard stop for all populated squares. Pointer inspection shares
 * the map surface with drag and pinch, leaving the pins and controls alone. */
export function useHeatProbe(kills?: readonly number[]) {
  const [spot, set] = useState<Probe>();
  const ordered = useMemo(
    () =>
      kills
        ?.map((_, i) => i)
        .filter((i) => kills[i])
        .sort((a, b) => kills[b] - kills[a]) ?? [],
    [kills],
  );
  const clear = () => set(undefined);
  useLayoutEffect(() => {
    clear();
    window.addEventListener('blur', clear);
    window.addEventListener('resize', clear);
    return () => {
      window.removeEventListener('blur', clear);
      window.removeEventListener('resize', clear);
    };
  }, [kills]);
  if (!kills || !ordered.length) return {};
  const inspect = (area: HTMLElement, target: number | { x: number; y: number }) => {
    const point = graphics.peek()?.reportSpot(target);
    if (!point) return clear();
    if (point.cell === spot?.cell) return;
    const rect = area.getBoundingClientRect();
    set({ cell: point.cell, x: point.x - rect.left, y: point.y - rect.top });
  };
  const events = {
    onPointerMoveCapture(e: Pointer) {
      if (e.buttons || e.target !== e.currentTarget) return clear();
      inspect(e.currentTarget, { x: e.clientX, y: e.clientY });
    },
    onPointerDownCapture(e: Pointer) {
      if (e.target !== e.currentTarget || !e.isPrimary) return clear();
      inspect(e.currentTarget, { x: e.clientX, y: e.clientY });
    },
    onPointerLeave(e: Pointer) {
      if (e.pointerType !== 'touch') clear();
    },
    onPointerCancelCapture: clear,
    onWheelCapture: clear,
  };
  const index = spot ? ordered.indexOf(spot.cell) : 0;
  const cell = ordered[Math.max(0, index)];
  const label = count(kills[cell]);
  const readout = (
    <div class="rdHeatProbe">
      <input
        type="range"
        min="0"
        max={ordered.length - 1}
        aria-label="Inspect kill density"
        aria-description="Use the arrow keys to visit areas from most kills to fewest."
        value={Math.max(0, index)}
        aria-valuetext={label + ' · Row ' + (1 + Math.floor(cell / 16)) + ', column ' + (1 + (cell % 16))}
        onFocus={(e) => inspect(e.currentTarget.parentElement!, cell)}
        onBlur={clear}
        onInput={(e) => inspect(e.currentTarget.parentElement!, ordered[+e.currentTarget.value])}
      />
      {spot && index >= 0 ? (
        <div class="rdHeatSpot" style={{ '--px': spot.x + 'px', '--py': spot.y + 'px' }}>
          <i />
          <strong>{label}</strong>
        </div>
      ) : (
        <span>
          <Crosshair /> Tap a glow to inspect
        </span>
      )}
    </div>
  );
  return { events, readout };
}
