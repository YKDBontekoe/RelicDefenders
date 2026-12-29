/** Process counters and bounded timing samples. Report tick and write quantiles in milliseconds without player labels. */
export class Metrics {
  steps = 0;
  patches = 0;
  bytes = 0;
  receipts = 0;
  retries = 0;
  rejected = 0;
  late = 0;
  dropped = 0;
  pending = 0;
  held = 0;
  unwritten = 0;
  writeFailures = 0;
  deliveryFailures = 0;
  publicBytes = 0;
  privateBytes = 0;
  controlBytes = 0;
  resyncs = 0;
  eventsPublished = 0;
  outboxFailures = 0;
  outboxLagMs = 0;
  maintenanceFailures = 0;
  private samples: number[] = [];
  private writes: number[] = [];
  sent(kind: 'public' | 'private' | 'control', size: number) {
    this.bytes += size;
    if (kind === 'public') this.publicBytes += size;
    else if (kind === 'private') this.privateBytes += size;
    else this.controlBytes += size;
  }
  measure(ms: number) {
    this.samples[this.steps++ % 3600] = ms;
  }
  written(ms: number) {
    this.writes[this.receipts++ % 500] = ms;
  }
  summary(data: number[]) {
    const sorted = data.slice().sort((a, b) => a - b);
    return [0.5, 0.95, 0.99].map((q) =>
      Number((sorted[Math.floor((sorted.length - 1) * q)] || 0).toFixed(3)),
    );
  }
  report(rooms: number, players: number) {
    const [p50, p95, p99] = this.summary(this.samples),
      [db50, db95, db99] = this.summary(this.writes);
    return {
      rooms,
      players,
      steps: this.steps,
      patches: this.patches,
      bytes: this.bytes,
      public_bytes: this.publicBytes,
      private_bytes: this.privateBytes,
      control_bytes: this.controlBytes,
      delivery_failures: this.deliveryFailures,
      resync_requests: this.resyncs,
      events_published: this.eventsPublished,
      outbox_failures: this.outboxFailures,
      outbox_lag_ms: this.outboxLagMs,
      maintenance_failures: this.maintenanceFailures,
      settlements: this.receipts,
      settlement_retries: this.retries,
      settlements_pending: this.pending,
      settlements_held: this.held,
      settlements_unwritten: this.unwritten,
      settlement_failures: this.writeFailures,
      rejected: this.rejected,
      late: this.late,
      dropped: this.dropped,
      tick_p50_ms: p50,
      tick_p95_ms: p95,
      tick_p99_ms: p99,
      write_p50_ms: db50,
      write_p95_ms: db95,
      write_p99_ms: db99,
      rss: process.memoryUsage().rss,
    };
  }
}
/** One aggregate for all rooms, the settlement queue and the transactional outbox worker. */
export const metrics = new Metrics();
