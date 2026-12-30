import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';

interface DialogProps {
  title: string;
  class?: string;
  header?: ComponentChildren;
  children: ComponentChildren;
  dismiss?: () => void;
}

/** Preserve the trigger for keyboard users. Existing form fields and the controller
 * navigation scope keep their normal order. Only an explicit backdrop action closes a dialog. */
export function Dialog({ title, class: cls = '', header, children, dismiss }: DialogProps) {
  const panel = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const trigger = document.activeElement;
    const node = panel.current;
    if (node && !node.contains(trigger)) node.focus({ preventScroll: true });
    return () => {
      if (trigger instanceof HTMLElement && trigger.isConnected && trigger !== document.body)
        trigger.focus({ preventScroll: true });
    };
  }, []);
  return (
    <div
      class="scrim"
      onMouseDown={(e) => {
        if (e.currentTarget === e.target) dismiss?.();
      }}
    >
      <section
        role="dialog"
        class={'panel modal ' + cls}
        tabIndex={-1}
        aria-modal="true"
        aria-label={title}
        ref={panel}
        onKeyDown={(event) => {
          if (event.key !== 'Tab') return;
          const items = Array.from(
            event.currentTarget.querySelectorAll<HTMLElement>(
              'button,input,select,textarea,a[href],[tabindex]',
            ),
          ).filter(
            (node) => node.tabIndex >= 0 && !node.matches(':disabled') && node.getClientRects().length,
          );
          if (!items.length) {
            event.preventDefault();
            return;
          }
          const current = document.activeElement;
          if (current === event.currentTarget || current === (event.shiftKey ? items[0] : items.at(-1))) {
            event.preventDefault();
            (event.shiftKey ? items.at(-1) : items[0])?.focus();
          }
        }}
      >
        {header ?? <h2>{title}</h2>}
        {children}
      </section>
    </div>
  );
}
