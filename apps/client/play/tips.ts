/** The game's own tooltips. Any element with a `title` gets one. While it shows, the browser's
 * attribute is emptied so the two never appear together, and it returns when the pointer leaves. */

const delay = 320;
/** Moving along a row of icons keeps showing tooltips without the first wait. */
const warmth = 450;
let hiddenAt = -Infinity;

type Host = { el: HTMLElement | SVGElement; text: string; borrowed?: string; x?: number };
let host: Host | undefined;
let bubble: HTMLElement | undefined;
let waiting: ReturnType<typeof setTimeout> | undefined;
let alive: ReturnType<typeof setInterval> | undefined;

type TipParts = { head: string; body: string; key: string };
/** "Back (Esc)" shows its key as a key. "Name · what it does" gets a heading. */
export function tipParts(text: string): TipParts {
  const shortcut = /^(.+) \(([^() ]{1,10})\)$/.exec(text);
  if (shortcut) return { head: shortcut[1], body: '', key: shortcut[2] };
  const at = text.indexOf(' · ');
  if (at > 0 && at <= 40) return { head: text.slice(0, at), body: text.slice(at + 3), key: '' };
  return text.length <= 40 ? { head: text, body: '', key: '' } : { head: '', body: text, key: '' };
}

function rewritten() {
  // The screen gave the element a new title, or cleared it, while the pointer rests on it.
  if (!host) return;
  host.text = host.el.getAttribute('title') ?? '';
  silence(host);
  if (!host.text) hide();
  else if (bubble) show();
}
let rewrites: MutationObserver | undefined;

function silence(h: Host) {
  rewrites ??= new MutationObserver(rewritten);
  rewrites.disconnect();
  if (h.el.hasAttribute('title')) {
    // Empty rather than absent, because a missing title falls back to the parent's.
    h.el.setAttribute('title', '');
    rewrites.observe(h.el, { attributes: true, attributeFilter: ['title'] });
  }
  // The title may be the element's only name for a screen reader.
  const named = h.el.hasAttribute('aria-label') && h.el.getAttribute('aria-label') !== h.borrowed;
  if (named || h.el.hasAttribute('aria-labelledby') || h.el.textContent?.trim()) return;
  if (h.text) h.el.setAttribute('aria-label', (h.borrowed = h.text));
}

function hide() {
  clearTimeout(waiting);
  clearInterval(alive);
  if (!bubble) return;
  bubble.remove();
  bubble = undefined;
  hiddenAt = performance.now();
}

function leave() {
  hide();
  rewrites?.disconnect();
  if (!host) return;
  const { el, text, borrowed } = host;
  if (text && el.getAttribute('title') === '') el.setAttribute('title', text);
  if (borrowed && el.getAttribute('aria-label') === borrowed) el.removeAttribute('aria-label');
  host = undefined;
}

function show() {
  if (!host) return;
  const { el, text, x } = host;
  hide();
  if (!text || !el.isConnected) return;
  silence(host);
  const { head, body, key } = tipParts(text);
  bubble = document.createElement('div');
  bubble.className = 'gameTip';
  bubble.popover = 'manual';
  // The element already carries this text for a screen reader.
  bubble.setAttribute('aria-hidden', 'true');
  for (const [tag, value] of [
    ['b', head],
    ['kbd', key],
    ['span', body],
  ])
    if (value) bubble.append(Object.assign(document.createElement(tag), { textContent: value }));
  document.body.append(bubble);
  bubble.showPopover();
  const box = el.getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = bubble;
  // A wide row shows its tooltip near the pointer instead of at a distant center.
  const center = x !== undefined && box.width > 260 ? x : box.left + box.width / 2;
  const above = box.bottom + 9 + height > innerHeight - 8;
  bubble.style.left = Math.max(8, Math.min(center - width / 2, innerWidth - 8 - width)) + 'px';
  bubble.style.top = Math.max(8, above ? box.top - 9 - height : box.bottom + 9) + 'px';
  bubble.dataset.side = above ? 'above' : 'below';
  alive = setInterval(() => {
    if (!el.isConnected || !el.getClientRects().length) leave();
  }, 200);
}

function enter(target: EventTarget | null, x?: number) {
  const el =
    target instanceof Element ? target.closest<HTMLElement | SVGElement>('[title],[data-tip]') : null;
  if (el && el === host?.el) return;
  leave();
  const text = el?.getAttribute('title') || el?.getAttribute('data-tip');
  if (!el || !text) return;
  host = { el, text, x };
  clearTimeout(waiting);
  waiting = setTimeout(show, performance.now() - hiddenAt < warmth ? 60 : delay);
}

export function setupTips() {
  // Without the popover layer the browser's own tooltips still work.
  if (!('showPopover' in HTMLElement.prototype)) return;
  const press = () => {
    hide();
    // Stay quiet until the pointer leaves, including the browser's tooltip.
    if (host) silence(host);
  };
  document.addEventListener(
    'pointerover',
    (e) => {
      if (e.pointerType === 'mouse') enter(e.target, e.clientX);
    },
    true,
  );
  document.documentElement.addEventListener('pointerleave', leave);
  document.addEventListener('pointerdown', press, true);
  document.addEventListener('wheel', press, { capture: true, passive: true });
  document.addEventListener('keydown', press, true);
  document.addEventListener('pointerlockchange', leave);
  window.addEventListener('blur', leave);
  // Keyboard and controller players see what an icon does when they reach it.
  document.addEventListener('focusin', (e) => {
    if (e.target instanceof HTMLElement && e.target.matches(':focus-visible,.padActive :focus'))
      enter(e.target);
  });
  document.addEventListener('focusout', (e) => {
    if (e.target === host?.el) leave();
  });
}
