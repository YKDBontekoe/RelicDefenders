/** Long enough that picking up one item never becomes a sweep by accident. */
export const collectHoldMs = 450;

/** Holding Interact after a pickup collects the rest of the pile, once per press.
 * The hold must begin on loot, so finishing a revive never sweeps the floor. */
export class CollectHold {
  private held = 0;
  private state: 'idle' | 'counting' | 'done' = 'idle';
  step(holding: boolean, loot: boolean, ms: number) {
    if (!holding) {
      this.state = 'idle';
      return false;
    }
    if (this.state === 'idle') {
      this.state = loot ? 'counting' : 'done';
      this.held = 0;
    }
    if (this.state !== 'counting') return false;
    this.held += ms;
    if (this.held < collectHoldMs) return false;
    this.state = 'done';
    return loot;
  }
}
