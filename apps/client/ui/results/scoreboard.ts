import type { Report, Snapshot } from '../../../../packages/sim/types';

export type SortColumn = 'name' | 'kills' | 'damage' | 'defenseDamage' | 'bossDamage' | 'revives';
export type Order = { column: SortColumn; ascending: boolean };

export function sortBy(previous: Order | undefined, column: SortColumn): Order {
  return { column, ascending: previous?.column === column ? !previous.ascending : column === 'name' };
}

/** Keep the replicated roster in seat order. Sort only the current table. */
export function standings({ players, reports }: Pick<Snapshot, 'players' | 'reports'>, order?: Order) {
  const rows = players.map((player) => ({ player, stats: reports[player.id] }));
  if (order) {
    const { column, ascending } = order;
    rows.sort((a, b) => {
      const diff =
        column === 'name' ? a.player.name.localeCompare(b.player.name) : a.stats[column] - b.stats[column];
      return ascending ? diff : -diff;
    });
  }
  return rows;
}

export function combatTotals(rows: { stats: Report }[]) {
  let damage = 0;
  let kills = 0;
  for (const { stats } of rows) {
    // Boss damage is already included in the hero and defense columns.
    damage += stats.damage + stats.defenseDamage;
    kills += stats.kills;
  }
  return { damage, kills };
}
