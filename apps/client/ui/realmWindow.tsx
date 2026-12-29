import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { listenRealm } from '../play/realmControls';
import type { RealmEvent } from '../play/realms';
import { realmSound } from '../play/sound';
import { realms } from '../render/core/realms';
import './realmWindow.css';

export function RealmWindow() {
  const anchor = useRef<HTMLDivElement>(null);
  const [discovery, show] = useState<RealmEvent>();
  useLayoutEffect(() => {
    let timeout = 0;
    const stop = listenRealm(anchor.current!.closest('main')!, (event) => {
      realmSound(event);
      if (event.kind !== 'travel') return;
      show(event);
      window.clearTimeout(timeout);
      timeout = window.setTimeout(() => show(undefined), 3300);
    });
    return () => {
      stop();
      window.clearTimeout(timeout);
    };
  }, []);
  return (
    <div class="realmWindow" ref={anchor} role="status" aria-atomic="true">
      {discovery && (
        <div class="realmName" key={discovery.index}>
          <div class="realmDots" aria-hidden="true">
            {realms.map((name, i) => (
              <i key={name} class={i === discovery.index ? 'current' : ''} />
            ))}
          </div>
          <div>{realms[discovery.index]}</div>
          {discovery.notice && <small>{discovery.notice}</small>}
        </div>
      )}
    </div>
  );
}
