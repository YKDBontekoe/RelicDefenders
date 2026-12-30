import { useEffect, useState } from 'preact/hooks';
import type { DailyRankings, DailyStandings } from '../../../../packages/progression';
import { me, request } from '../../store';

/** Omit difficulty and party to open the board the player improved last. A run finds its own board. */
type BoardChoice = { run: string } | { day?: number; difficulty?: number; party?: number };
export const utcDay = (now = Date.now()) => Math.floor(now / 86400000);

export function boardQuery(realm: string, choice: BoardChoice) {
  const query = new URLSearchParams({ realm });
  for (const [key, value] of Object.entries(choice)) if (value !== undefined) query.set(key, String(value));
  return query.toString();
}
export function ordinal(n: number) {
  const tens = n % 100;
  if (tens > 10 && tens < 14) return n + 'th';
  return n + (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
}
/** Describe a place only where there is someone to compare with. */
export function placing({ mine, total }: DailyStandings, audience: string) {
  return mine && total > 1
    ? ordinal(mine.rank) + ' of ' + total.toLocaleString('en-US') + ' ' + audience
    : '';
}

/** Keep the previous board while its replacement loads. A late reply never replaces a newer choice. */
export function useRankings(choice: BoardChoice) {
  const { id, realm } = me();
  const query = boardQuery(realm, choice);
  const key = id + '?' + query;
  const [reply, receive] = useState<{ key: string; data?: DailyRankings }>();
  const [attempt, again] = useState(0);
  useEffect(() => {
    let active = true;
    void request<DailyRankings>('daily?' + query).then(
      (data) => {
        if (active) receive({ key, data });
      },
      () => {
        if (active) receive({ key });
      },
    );
    return () => {
      active = false;
    };
  }, [key, query, attempt]);
  const current = reply?.key === key;
  return {
    data: reply?.data,
    loading: !current,
    failed: current && !reply.data,
    retry: () => {
      receive(undefined);
      again(attempt + 1);
    },
  };
}
