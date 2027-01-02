/** The game's own list for every `<select>`. The real field stays in the page and keeps the value,
 * label and events, so screens write an ordinary select and never know about this layer. */

let close: ((refocus?: boolean) => void) | undefined;
let serial = 0;

const fieldOf = (target: EventTarget | null) => {
  const field = target instanceof Element ? target.closest('select') : null;
  return field && !field.disabled && !field.multiple ? field : undefined;
};

/** "Maps · 80%" and "Iron · Locked" line up their last part on the right. */
export function optionParts(text: string, disabled = false): [name: string, detail: string] {
  const clean = text.replace(/\s+/g, ' ').trim();
  const at = clean.lastIndexOf(' · ');
  if (at < 0) return [clean, ''];
  const detail = clean.slice(at + 3);
  return disabled || /^\d[\d,]*(%| \/ \d[\d,]*)?$/.test(detail) ? [clean.slice(0, at), detail] : [clean, ''];
}

/** Place a list under its field, over it, or across it when neither side has room. */
export function listTop(top: number, bottom: number, height: number, screen: number, gap = 6) {
  if (bottom + gap + height <= screen - gap) return bottom + gap;
  if (top - gap - height >= gap) return top - gap - height;
  return Math.max(gap, Math.min(bottom + gap, screen - gap - height));
}

/** The first choice after `from` that starts with the typed letters, wrapping around. */
export function typedMatch(names: string[], typed: string, from: number) {
  const wanted = typed.toLowerCase();
  // Repeating one letter steps through its matches. A longer word may still match the current row.
  const repeated = [...wanted].every((letter) => letter === wanted[0]);
  const start = repeated ? from + 1 : from;
  const prefix = repeated ? wanted[0] : wanted;
  for (let n = 0; n < names.length; n++) {
    const i = (Math.max(0, start) + n) % names.length;
    if (names[i].toLowerCase().startsWith(prefix)) return i;
  }
  return -1;
}

function labelFor(field: HTMLSelectElement) {
  const label = field.labels?.[0];
  const text =
    label &&
    Array.from(label.childNodes)
      .filter((node) => !node.contains(field))
      .map((node) => node.textContent)
      .join(' ');
  return field.getAttribute('aria-label') || text?.trim() || 'Choices';
}

function buildList(field: HTMLSelectElement, options: HTMLOptionElement[]) {
  const layer = document.createElement('div');
  layer.className = 'picker';
  layer.popover = 'manual';
  const list = document.createElement('div');
  list.className = 'pickerList';
  list.tabIndex = 0;
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', labelFor(field));
  // Controllers pass arrows to a roving group instead of moving to a neighboring control.
  list.dataset.roving = '';
  const id = 'picker' + ++serial;
  const names: string[] = [];
  const rows = options.map((option, i) => {
    const row = document.createElement('div');
    row.id = id + '-' + i;
    row.className = 'pickerRow';
    row.setAttribute('role', 'option');
    row.setAttribute('aria-selected', String(option.selected));
    if (option.disabled) row.setAttribute('aria-disabled', 'true');
    if (option.dataset.tint) row.style.setProperty('--tint', option.dataset.tint);
    const [name, detail] = optionParts(option.text, option.disabled);
    names.push(name);
    for (const [tag, text] of [
      ['span', name],
      ['small', detail],
    ]) {
      if (!text) continue;
      const part = document.createElement(tag);
      part.textContent = text;
      row.append(part);
    }
    return row;
  });
  list.append(...rows);
  layer.append(list);
  return { layer, list, rows, names };
}

function open(field: HTMLSelectElement, touch: boolean) {
  close?.();
  const options = Array.from(field.options).filter((option) => !option.hidden);
  if (!options.length) return;
  const { layer, list, rows, names } = buildList(field, options);
  let active = -1;
  const mark = (i: number, scroll = true) => {
    if (i < 0 || options[i].disabled) return;
    rows[active]?.removeAttribute('data-active');
    active = i;
    rows[i].dataset.active = '';
    list.setAttribute('aria-activedescendant', rows[i].id);
    if (scroll) rows[i].scrollIntoView({ block: 'nearest' });
  };
  const move = (from: number, step: number) => {
    for (let i = from; i >= 0 && i < options.length; i += step) if (!options[i].disabled) return mark(i);
  };
  const choose = (i: number) => {
    const option = options[i];
    if (!option || option.disabled) return;
    const changed = option.isConnected && field.isConnected && !field.disabled && !option.selected;
    close?.();
    if (!changed) return;
    option.selected = true;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
  };

  let typed = '',
    typedAt = 0;
  list.addEventListener('keydown', (e) => {
    // The game's shortcuts listen on the window. Nothing typed here belongs to them.
    e.stopPropagation();
    if (e.ctrlKey || e.metaKey) return;
    const page = Math.max(1, Math.floor(list.clientHeight / (rows[0].offsetHeight || 1)) - 1);
    if (e.key === 'ArrowDown' && !e.altKey) move(active + 1, 1);
    else if (e.key === 'ArrowUp' && !e.altKey) move(active - 1, -1);
    else if (e.key === 'PageDown') move(Math.min(options.length - 1, active + page), -1);
    else if (e.key === 'PageUp') move(Math.max(0, active - page), 1);
    else if (e.key === 'Home') move(0, 1);
    else if (e.key === 'End') move(options.length - 1, -1);
    else if (e.key === 'Enter' || (e.key === ' ' && !typed)) choose(active);
    else if (e.key === 'Escape' || e.key === 'Tab' || e.altKey) close?.();
    else if (e.key.length === 1) {
      if (e.timeStamp - typedAt > 700) typed = '';
      typedAt = e.timeStamp;
      typed += e.key;
      mark(typedMatch(names, typed, active));
    } else return;
    e.preventDefault();
  });
  list.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'touch' && e.target instanceof Element)
      mark(rows.indexOf(e.target.closest<HTMLDivElement>('.pickerRow')!), false);
  });
  layer.addEventListener('click', (e) => {
    const row = e.target instanceof Element ? e.target.closest<HTMLDivElement>('.pickerRow') : null;
    if (row) choose(rows.indexOf(row));
    // A controller's confirm button clicks the focused list itself.
    else if (e.target === list && !e.isTrusted) choose(active);
  });
  // A press outside only closes the list, as the browser's did. It must not reach a dialog's backdrop.
  for (const kind of ['pointerdown', 'mousedown'] as const)
    layer.addEventListener(kind, (e) => {
      e.stopPropagation();
      if (kind === 'mousedown' && e.target === layer) {
        e.preventDefault();
        close?.();
      }
    });

  const place = () => {
    const box = field.getBoundingClientRect();
    list.style.minWidth = Math.min(box.width, innerWidth - 16) + 'px';
    const { offsetWidth: width, offsetHeight: height } = list;
    const styles = getComputedStyle(document.documentElement);
    const inset = (edge: string) => 8 + (parseFloat(styles.getPropertyValue('--safe-' + edge)) || 0);
    const right = innerWidth - inset('right') - width;
    list.style.left = Math.max(inset('left'), Math.min(box.left, right)) + 'px';
    const top = listTop(box.top, box.bottom, height, innerHeight);
    list.style.top = top + 'px';
    list.style.transformOrigin = top < box.top ? 'bottom' : 'top';
  };
  const dismiss = () => close?.();
  // The screen behind can change on its own, for example when a party leader starts a mission.
  const watch = new MutationObserver(() => {
    if (!field.isConnected || field.disabled || !field.getClientRects().length) close?.();
  });
  close = (refocus = !touch) => {
    close = undefined;
    watch.disconnect();
    window.removeEventListener('resize', dismiss);
    layer.remove();
    delete field.dataset.open;
    // Focusing a select after a touch opens the system list on some phones.
    if (refocus && field.isConnected) field.focus({ preventScroll: true });
  };
  document.body.append(layer);
  layer.showPopover();
  field.dataset.open = '';
  place();
  list.focus({ preventScroll: true });
  watch.observe(document.body, { childList: true, subtree: true, attributeFilter: ['disabled', 'hidden'] });
  window.addEventListener('resize', dismiss);
  const current = options.findIndex((option) => option.selected && !option.disabled);
  if (current >= 0) {
    mark(current);
    rows[current].scrollIntoView({ block: 'center' });
  } else move(0, 1);
}

const supported = () => 'showPopover' in HTMLElement.prototype;
export const pickerOpen = () => !!close;
/** For controllers, which have no browser list to fall back on. */
export function openPicker(field: HTMLSelectElement) {
  if (!supported() || field.disabled) return false;
  open(field, false);
  return true;
}
export function closePicker() {
  const shown = !!close;
  close?.();
  return shown;
}

export function setupPicker() {
  // Without the popover layer the browser's own list still works.
  if (!supported()) return;
  let tap: { field: HTMLSelectElement; x: number; y: number } | undefined;
  document.addEventListener(
    'mousedown',
    (e) => {
      const field = e.button === 0 && fieldOf(e.target);
      if (!field) return;
      e.preventDefault();
      open(field, false);
    },
    true,
  );
  document.addEventListener(
    'touchstart',
    (e) => {
      const field = e.touches.length === 1 && fieldOf(e.target);
      tap = field ? { field, x: e.touches[0].clientX, y: e.touches[0].clientY } : undefined;
    },
    { capture: true, passive: true },
  );
  document.addEventListener(
    'touchend',
    (e) => {
      const start = tap;
      const end = e.changedTouches[0];
      tap = undefined;
      if (!start || !e.cancelable || Math.hypot(end.clientX - start.x, end.clientY - start.y) > 12) return;
      // Cancelling the touch also cancels the mouse press that would open the system list.
      e.preventDefault();
      if (!start.field.disabled) open(start.field, true);
    },
    { capture: true, passive: false },
  );
  document.addEventListener('touchcancel', () => (tap = undefined), { capture: true, passive: true });
  document.addEventListener(
    'keydown',
    (e) => {
      const field = fieldOf(e.target);
      if (!field || e.ctrlKey || e.metaKey) return;
      if (!['Enter', ' ', 'ArrowDown', 'ArrowUp', 'F4'].includes(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) open(field, false);
    },
    true,
  );
}
