import { useLayoutEffect, useRef, useCallback } from 'preact/hooks';

import { treeRadius, type Point } from './skillPaths';

type Camera = Point & { zoom: number };
const origin = { x: 0, y: 0 };
// Leave room for both floating toolbars when they extend into the overview.
function overviewScale(width: number, height: number) {
  const inset = width < height + 250 ? 112 : 0;
  return Math.min(width, Math.max(80, height - inset)) / (treeRadius * 2 + 160);
}
function gesture(pointers: Map<number, Point>) {
  const [a, b] = pointers.values();
  return b
    ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, span: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) }
    : { ...a, span: 1 };
}

// Keep pointer motion local to the transform. Moving the viewport shouldn't
// require reconciling a thousand buttons and their connectors on every frame.
export function useSkillCamera(focus?: Point) {
  const surface = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const view = useRef<Camera>({ ...origin, zoom: 1 });
  const held = useRef(new Map<number, Point>()).current;
  const dragged = useRef(false);
  const limits = useCallback(() => {
    const { clientWidth: w, clientHeight: h } = surface.current!;
    const size = Math.min(w, h);
    return {
      min: overviewScale(w, h),
      home: Math.min(1.35, Math.max(size / 997, Math.min(size / 540, 0.64))),
      max: 2.5,
    };
  }, []);
  const position = useCallback((center: Point, zoom: number) => {
    const scale = treeRadius / Math.max(treeRadius, Math.hypot(center.x, center.y));
    const x = center.x * scale,
      y = center.y * scale;
    view.current = { x, y, zoom };
    const el = world.current!;
    el.style.transform = 'scale(' + zoom + ') translate(' + -x + 'px,' + -y + 'px)';
    el.classList.toggle('showFocus', zoom >= 0.88);
    el.dataset.detail = zoom < 0.37 ? 'far' : zoom < 0.62 ? 'mid' : 'near';
  }, []);
  const home = useCallback(() => position(origin, limits().home), [position, limits]);
  const jump = useCallback((point: Point) => position(point, Math.max(1, view.current.zoom)), [position]);
  function move(factor: number, from = origin, to = from) {
    const { min, max } = limits();
    const prev = view.current;
    const zoom = Math.max(min, Math.min(max, prev.zoom * factor));
    position(
      {
        x: prev.x + from.x / prev.zoom - to.x / zoom,
        y: prev.y + from.y / prev.zoom - to.y / zoom,
      },
      zoom,
    );
  }
  useLayoutEffect(() => {
    const el = surface.current!;
    let w = el.clientWidth,
      h = el.clientHeight;
    home();
    const stop = () => held.clear();
    const resize = new ResizeObserver(() => {
      if (w === el.clientWidth && h === el.clientHeight) return;
      stop();
      const last = view.current;
      if (last.x === 0 && last.y === 0) {
        if (last.zoom <= overviewScale(w, h) + 0.001) position(origin, limits().min);
        else home();
      }
      w = el.clientWidth;
      h = el.clientHeight;
    });
    resize.observe(el);
    window.addEventListener('blur', stop);
    return () => {
      resize.disconnect();
      window.removeEventListener('blur', stop);
    };
  }, [held, home, limits, position]);
  useLayoutEffect(() => {
    if (focus) jump(focus);
  }, [focus, jump]);
  function local(e: MouseEvent) {
    const r = surface.current!.getBoundingClientRect();
    return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 };
  }
  function down(e: PointerEvent) {
    if (e.button !== 0 || held.size >= 2) return;
    dragged.current = held.size > 0;
    held.set(e.pointerId, local(e));
    const hit = (e.target as Element).closest('button') ?? surface.current!;
    hit.setPointerCapture(e.pointerId);
  }
  function drag(e: PointerEvent) {
    if (!held.has(e.pointerId)) return;
    const from = gesture(held);
    const point = local(e);
    if (!dragged.current && Math.hypot(point.x - from.x, point.y - from.y) < 5) return;
    dragged.current = true;
    held.set(e.pointerId, point);
    const to = gesture(held);
    move(to.span / from.span, from, to);
  }
  const release = (e: PointerEvent) => {
    held.delete(e.pointerId);
  };
  return {
    surface,
    world,
    home,
    jump,
    zoom: (scale: number) => move(scale),
    overview: () => position(origin, limits().min),
    select: (point: Point) => {
      if (view.current.zoom < 0.54) jump(point);
    },
    reveal: (point: Point) => {
      const { x, y, zoom } = view.current;
      const el = surface.current!;
      if (
        Math.abs(x - point.x) * zoom > el.clientWidth / 2 - 55 ||
        Math.abs(y - point.y) * zoom > el.clientHeight / 2 - 65
      )
        position(point, zoom);
    },
    handlers: {
      onPointerDown: down,
      onPointerMove: drag,
      onPointerUp: release,
      onPointerCancel: release,
      onLostPointerCapture: release,
      onClickCapture: (e: MouseEvent) => {
        if (dragged.current && e.detail) e.stopPropagation();
      },
      onWheel: (e: WheelEvent) => {
        e.preventDefault();
        move(Math.exp(-e.deltaY * (e.deltaMode === 0 ? 0.0018 : 0.04)), local(e));
      },
    },
  };
}
