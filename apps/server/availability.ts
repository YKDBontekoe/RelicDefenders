import { readFileSync } from 'node:fs';
import { RuleError } from '../../packages/progression/loot';
import { rooms } from './registry';
import { log } from './log';

/** Keep the operator's release decision separate from dependency health. A validating candidate may answer readiness probes but may never take seats or writes. */
export class Availability {
  ready = false;
  draining = false;
  stopping = false;
  writes = 0;
  readonly gate = process.env.RELIC_GATE;
  validating = !!this.gate;

  async mutate<T>(operation: () => Promise<T>) {
    if (this.draining || this.validating)
      throw new RuleError('Update pending. Vault changes are paused.', 503, 'RULE');
    this.writes++;
    try {
      return await operation();
    } finally {
      this.writes--;
    }
  }
  private setDrain(value: boolean) {
    if (this.stopping || this.draining === value) return;
    this.draining = value;
    for (const room of rooms.values()) room.updateMaintenance();
    log(value ? 'draining' : 'open');
  }

  watch() {
    const gate = this.gate;
    if (gate) {
      // A read-only directory contains only the host's atomic admission decision.
      // An unapproved candidate can pass dependency checks but cannot take seats.
      const syncGate = () => {
        if (this.stopping) return;
        let state: string;
        try {
          state = readFileSync(gate, 'utf8').trim();
        } catch {
          // Fail closed on startup. A missing file must never evict a live party.
          return;
        }
        const build = process.env.RELIC_BUILD;
        if (state !== 'open ' + build && state !== 'drain ' + build) return;
        this.validating = false;
        this.setDrain(state === 'drain ' + build);
      };
      syncGate();
      setInterval(syncGate, 500).unref();
    }
    // Keep legacy tooling safe even if it sends a toggle to a managed process.
    // Without a handler, the default action for SIGUSR2 can terminate Node.
    process.on('SIGUSR2', () => {
      if (!gate) this.setDrain(!this.draining);
    });
  }
}
