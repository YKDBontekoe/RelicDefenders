import { signal } from '@preact/signals';
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { Lens } from '../render/core/api';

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
