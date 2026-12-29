import type { Hero, Player } from '../../../packages/sim/types';

export function lowHealth(hero: Hero) {
  return hero.hp <= hero.maxHp * 0.3;
}

export function allyStatus(player: Player) {
  if (!player.connected) return 'Away';
  const seconds = Math.ceil(player.timer / 30);
  switch (player.state) {
    case 'down':
      return 'Revive · ' + seconds + 's';
    case 'dead':
      return seconds > 0 ? 'Respawn · ' + seconds + 's' : 'Spectating';
    case 'extracted':
      return 'Extracted';
    case 'alive':
      return '';
  }
}
