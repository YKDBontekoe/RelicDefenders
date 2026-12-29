import type { Client } from '@colyseus/core';
import { z } from 'zod';
import { MessageBudget } from './security';
import { sendMessage } from './delivery';
import { measure } from './observability/measurements';
import { metrics } from './metrics';
import type { Member } from './registry';

const id = z.string().min(1).max(100);
const signal = z.strictObject({
  to: id,
  description: z.object({ type: z.enum(['offer', 'answer']), sdp: z.string().max(12000) }).optional(),
  candidate: z
    .object({
      candidate: z.string().max(1600),
      sdpMid: z.string().nullable().optional(),
      sdpMLineIndex: z.number().nullable().optional(),
      usernameFragment: z.string().nullable().optional(),
    })
    .optional(),
});

type Receive = (
  name: Parameters<MessageBudget['allow']>[0],
  handler: (client: Client, data: unknown) => void,
) => void;

/** Filter stale sockets before touching a seat. Never relay chat or voice data between blocked players. */
export class Relay {
  private readonly voice = new Set<string>();
  constructor(
    private readonly members: Map<string, Member>,
    private readonly party: () => void,
  ) {}
  leave(id: string) {
    this.voice.delete(id);
  }
  peers(id: string) {
    return [...this.voice].filter((other) => !this.blocked(other, id));
  }
  blocked(a: string, b: string) {
    return !!this.members.get(a)?.blocked.includes(b) || !!this.members.get(b)?.blocked.includes(a);
  }
  updateBlocks(player: string, ids: string[]) {
    const member = this.members.get(player);
    if (!member || (member.blocked.length === ids.length && ids.every((id) => member.blocked.includes(id))))
      return;
    member.blocked = ids;
    // Existing WebRTC peers are closed when the recipient's roster changes.
    this.party();
  }

  bind(subscribe: Receive, disposed: () => boolean) {
    // Transport events queued by the old socket must never mutate its new seat.
    const budgets = new WeakMap<Client, MessageBudget>();
    const receive = (
      name: Parameters<MessageBudget['allow']>[0],
      handler: (client: Client, data: unknown) => void,
    ) =>
      subscribe(name, (client, data) => {
        if (disposed() || this.members.get(client.userData)?.client !== client) return;
        let budget = budgets.get(client);
        if (!budget) budgets.set(client, (budget = new MessageBudget()));
        if (!budget.allow(name)) {
          metrics.rejected++;
          metrics.socketLimited++;
          return;
        }
        const start = performance.now();
        try {
          handler(client, data);
        } finally {
          measure.message.record(performance.now() - start, { channel: name });
        }
      });
    receive('chat', (c, text) => {
      const id = c.userData as string,
        m = this.members.get(id);
      if (!m || typeof text !== 'string' || !text.trim() || Date.now() - (m.lastChat ?? 0) < 600) return;
      m.lastChat = Date.now();
      for (const [to, member] of this.members)
        if (member.client && !this.blocked(id, to))
          sendMessage(member.client, 'chat', {
            id,
            name: m.profile.name,
            text: text.trim().slice(0, 230),
          });
    });
    receive('voice', (c, on) => {
      if (typeof on !== 'boolean') return;
      const who = c.userData as string;
      if ((on === true) === this.voice.has(who)) return;
      if (on === true) this.voice.add(who);
      else this.voice.delete(who);
      this.party();
    });
    receive('signal', (c, msg) => {
      const result = signal.safeParse(msg);
      if (!result.success) return;
      const { to, ...data } = result.data,
        from = c.userData as string,
        m = this.members.get(to);
      if (m?.client && from !== to && !this.blocked(from, to) && this.voice.has(from) && this.voice.has(to))
        sendMessage(m.client, 'signal', { from, ...data });
    });

    return receive;
  }
}
