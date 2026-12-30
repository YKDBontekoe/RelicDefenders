import { useEffect, useState } from 'preact/hooks';
import { party } from '../state';

export function Reconnecting({ id, compact }: { id: string; compact?: boolean }) {
  const group = party.value;
  const seat = group?.reconnecting?.find((r) => r.id === id);
  const deadline = seat && group?.receivedAt !== undefined ? group.receivedAt + seat.remainingMs : undefined;
  const [, refresh] = useState(0);
  useEffect(() => {
    if (deadline === undefined || performance.now() >= deadline) return;
    const timer = window.setInterval(() => {
      refresh((n) => n + 1);
      if (performance.now() >= deadline) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [deadline]);
  const seconds = deadline === undefined ? 0 : Math.max(0, Math.ceil((deadline - performance.now()) / 1000));
  return (
    <span class="honey" title={seconds > 0 ? 'Reconnecting · Seat reserved' : 'Reconnecting'}>
      {compact ? 'Away' : 'Reconnecting'}
      {seconds > 0 && (compact ? ' · ' : ' · Seat held for ') + seconds + 's'}
    </span>
  );
}
