import { signal } from '@preact/signals';
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { Lens, Renderer } from '../render/core/api';

export const previewBounds = signal<Lens['preview']>();

/** This empty grid cell reserves the unobstructed part of the 3D surface.
 * Measuring only on resize keeps layout reads off the render loop. */
export function Preview() {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = box.current!;
    const measure = () => {
      const { x, y, width, height } = element.getBoundingClientRect();
      previewBounds.value = width && height ? { x, y, width, height } : undefined;
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    window.addEventListener('resize', measure);
    measure();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
      previewBounds.value = undefined;
    };
  }, []);
  return <div ref={box} class="sceneWindow" aria-hidden="true" />;
}

/** Renderer projections use the canvas origin. Pins inside a preview use its local origin. */
export function setPins(r: Renderer, type: 'world' | 'camp', box?: Lens['preview']) {
  const points = type === 'world' ? r.worldPins() : r.campPins();
  const pins = document.querySelectorAll<HTMLElement>('[data-pin="' + type + '"]');
  pins.forEach((pin, i) => {
    const p = points[i];
    const x = p?.x - (box?.x ?? 0);
    const y = p?.y - (box?.y ?? 0);
    if (!p?.visible || (box && (x < 0 || y < 0 || x > box.width || y > box.height))) {
      pin.style.visibility = 'hidden';
      return;
    }
    pin.style.visibility = 'visible';
    pin.style.left = Math.round(x) + 'px';
    pin.style.top = Math.round(y) + 'px';
  });
}
