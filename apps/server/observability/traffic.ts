import type { Client } from '@colyseus/core';
import { measure } from './measurements';

const sent = new WeakMap<Client, { outgoing: number }>();

/** Count WebSocket message bytes before application decoding, without re-encoding
 * untrusted payloads. Outgoing totals use the same encoded application bytes as delivery. */
export function trackTraffic(client: Client, traffic: { incoming: number; outgoing: number }) {
  const receive = (bytes: Uint8Array) => {
    if (!Number.isSafeInteger(bytes?.byteLength)) return;
    traffic.incoming += bytes.byteLength;
    measure.incoming.record(bytes.byteLength);
    measure.messages.record(1, { direction: 'in' });
  };
  sent.set(client, traffic);
  client.ref?.on('message', receive);
  return () => {
    client.ref?.off('message', receive);
    sent.delete(client);
  };
}

/** Attribute successful deliveries to a room without adding its ID to metric labels. */
export function sentTraffic(client: Client, bytes: number) {
  const traffic = sent.get(client);
  if (traffic) traffic.outgoing += bytes;
  measure.messages.record(1, { direction: 'out' });
}
