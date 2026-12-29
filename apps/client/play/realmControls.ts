import { graphics } from '../store';
import { menuRealms, type RealmEvent } from './realms';

const blocked =
  'button, a, input, select, textarea, label, header, footer, nav, [role=button], [contenteditable], .campl, .campr, .deckStrip, .sign, .corner';
function openSpace(target: EventTarget | null) {
  return target instanceof Element && !target.closest(blocked);
}

/** Only an empty part of the current menu can start a gesture. A captured
 * press may end over a control without choosing a hero or starting a run. */
export function listenRealm(surface: HTMLElement, notify: (event: RealmEvent) => void) {
  const events = new AbortController();
  const options = { signal: events.signal };
  function down(e: PointerEvent) {
    if (!e.isPrimary || e.button !== 0 || !openSpace(e.target) || !graphics.peek()) return;
    if (menuRealms.start(e.pointerId, e.clientX, e.clientY, surface.clientWidth, performance.now())) {
      surface.setPointerCapture(e.pointerId);
    }
  }
  function move(e: PointerEvent) {
    if (e.pointerType === 'mouse')
      menuRealms.hover((2 * e.clientX) / innerWidth - 1, (2 * e.clientY) / innerHeight - 1);
    menuRealms.move(e.pointerId, e.clientX, e.clientY);
  }
  function up(e: PointerEvent) {
    const event = menuRealms.stop(
      e.pointerId,
      e.clientX,
      e.clientY,
      performance.now(),
      graphics.peek()?.realmTargets() ?? [],
    );
    if (event) notify(event);
  }
  function scroll(e: WheelEvent) {
    if (
      !graphics.peek() ||
      e.ctrlKey ||
      !openSpace(e.target) ||
      Math.abs(e.deltaX) <= Math.abs(e.deltaY) * 1.4
    )
      return;
    const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? surface.clientWidth : 1;
    e.preventDefault();
    const event = menuRealms.scroll(e.deltaX * k, e.deltaY * k, performance.now());
    if (event) notify(event);
  }
  const cancel = (e: PointerEvent) => menuRealms.cancel(performance.now(), e.pointerId);
  const clear = () => menuRealms.cancel(performance.now());
  surface.addEventListener('pointerdown', down, options);
  surface.addEventListener('pointermove', move, options);
  surface.addEventListener('pointerleave', () => menuRealms.hover(0, 0), options);
  surface.addEventListener('pointerup', up, options);
  surface.addEventListener('pointercancel', cancel, options);
  surface.addEventListener('lostpointercapture', cancel, options);
  surface.addEventListener('wheel', scroll, { ...options, passive: false });
  window.addEventListener('blur', clear, options);
  window.addEventListener('resize', clear, options);
  return () => {
    events.abort();
    clear();
  };
}
