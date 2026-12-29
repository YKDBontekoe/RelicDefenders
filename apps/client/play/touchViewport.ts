import { effect, signal } from '@preact/signals';
import { toast } from '../store';
import { measureHud } from '../settings';

const coarse = matchMedia('(pointer: coarse)');
export const touchUI = signal(coarse.matches);
export const fullscreen = signal(!!document.fullscreenElement);
export const canFullscreen = signal(!!document.fullscreenEnabled);
export const safeInsets = { top: 0, right: 0, left: 0, bottom: 0 };

export async function toggleFullscreen() {
  if (!canFullscreen.peek()) return;
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    toast('Fullscreen is unavailable in this browser.');
  }
}

// The visual viewport contracts for the software keyboard in browsers
// that leave layout coordinates unchanged. Only the overlay follows it.
function viewport() {
  measureHud();
  const v = window.visualViewport;
  const root = document.documentElement;
  const typing = document.activeElement?.matches('input, textarea, [contenteditable]');
  const raised = v && v.scale === 1 && typing && innerHeight - v.height > 64;
  root.toggleAttribute('data-keyboard', !!raised);
  root.style.setProperty('--viewport-height', raised ? Math.round(v.height) + 'px' : '100dvh');
  root.style.setProperty('--viewport-top', raised ? Math.round(v.offsetTop) + 'px' : '0px');
}

function insets() {
  const styles = getComputedStyle(document.documentElement);
  for (const edge of ['left', 'right', 'top', 'bottom'] as const) {
    safeInsets[edge] = parseFloat(styles.getPropertyValue('--safe-' + edge)) || 0;
  }
}

export function setupViewport(release: () => void) {
  effect(() => {
    document.documentElement.toggleAttribute('data-touch-ui', touchUI.value);
  });
  const switchInput = (touch: boolean) => {
    if (touch !== touchUI.peek()) {
      release();
      touchUI.value = touch;
    }
  };
  coarse.addEventListener('change', () => switchInput(coarse.matches));
  window.addEventListener(
    'pointerdown',
    (event) => {
      if (event.pointerType === 'touch' || event.pointerType === 'pen') switchInput(true);
      else if (event.pointerType === 'mouse') switchInput(false);
    },
    true,
  );
  document.addEventListener('fullscreenchange', () => {
    fullscreen.value = !!document.fullscreenElement;
    viewport();
  });
  window.addEventListener('resize', viewport);
  window.addEventListener('resize', insets);
  window.visualViewport?.addEventListener('resize', viewport);
  window.visualViewport?.addEventListener('scroll', viewport);
  document.addEventListener('focusin', viewport);
  document.addEventListener('focusout', viewport);
  viewport();
  insets();
}
