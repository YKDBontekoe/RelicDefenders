import { telemetry } from './telemetry';
import type { ComponentChildren } from 'preact';
import { useErrorBoundary, useLayoutEffect, useRef } from 'preact/hooks';
import { signal } from '@preact/signals';

// Outside the failed subtree so keyboard, touch and gamepad can release held actions.
export const recovering = signal(false);

interface Props {
  children: ComponentChildren;
  inMatch: boolean;
  onReturn?: () => void;
}

/** Remount only the current screen. The room and display loop live outside this tree. */
export function ScreenBoundary({ children, inMatch, onReturn }: Props) {
  const [error, retry] = useErrorBoundary();
  const button = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (!error) return;
    telemetry.error('screen', error);
    recovering.value = true;
    button.current?.focus();
    return () => {
      recovering.value = false;
    };
  }, [error]);
  if (!error) return <>{children}</>;
  return (
    <div class="scrim">
      <section
        class="panel modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="recovery-title"
        aria-describedby="recovery-description"
      >
        <h2 id="recovery-title">Screen interrupted</h2>
        <p id="recovery-description">
          {inMatch
            ? 'The match continues while you retry. Returning to camp leaves the party.'
            : 'This screen could not load. Try opening it again.'}
        </p>
        <button class="btn" type="button" ref={button} onClick={retry}>
          Try again
        </button>
        {onReturn && (
          <button
            class="btn"
            type="button"
            onClick={() => {
              onReturn();
              retry();
            }}
          >
            Return to camp
          </button>
        )}
      </section>
    </div>
  );
}
