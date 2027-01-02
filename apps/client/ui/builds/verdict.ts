/** Every change counts once. Only a clean sweep is called an upgrade, because the game cannot know
 * whether a player values speed over health. */
export function verdict(changes: { value: number }[], powerGained: boolean, powerLost: boolean) {
  const better = changes.filter((c) => c.value > 0).length + +powerGained;
  const worse = changes.filter((c) => c.value < 0).length + +powerLost;
  const title = !better && !worse ? 'No difference' : !worse ? 'Upgrade' : !better ? 'Weaker' : 'Trade-off';
  return { better, worse, title };
}
