import { once } from 'node:events';
import { createConnection, createServer, type Socket } from 'node:net';
import { random } from '../packages/content/random';

export type Conditions = { base: number; jitter: number };

// Each SDK admission gets a single-use loopback listener. Delay the opaque
// byte stream in both directions. Never decode, log or persist the payload.
export class LocalLink {
  private server = createServer((client) => this.connect(client));
  private sockets: Socket[] = [];
  private cancel: (() => void)[] = [];
  constructor(
    private port: number,
    private condition: Conditions,
    private seed: number,
    private holds: number[],
  ) {}
  async listen() {
    this.server.listen(0, '127.0.0.1');
    await once(this.server, 'listening');
    const address = this.server.address();
    if (!address || typeof address === 'string') throw Error('Expected a loopback port');
    return '127.0.0.1:' + address.port;
  }
  private connect(client: Socket) {
    if (this.sockets.length || client.remoteAddress !== '127.0.0.1') {
      client.destroy();
      return;
    }
    this.server.close();
    const game = createConnection(this.port, '127.0.0.1');
    this.sockets = [game, client];
    for (const socket of this.sockets) {
      socket.setNoDelay(true);
      socket.on('error', () => this.close());
      socket.on('close', () => this.close());
    }
    this.delay(client, game, this.seed);
    this.delay(game, client, this.seed + 1);
  }
  private delay(from: Socket, to: Socket, seed: number) {
    const roll = random(seed);
    const { base, jitter } = this.condition;
    const pending: { due: number; arrival: number; data: Buffer }[] = [];
    let timer: NodeJS.Timeout | undefined;
    const send = () => {
      timer = undefined;
      while (pending.length && !to.destroyed) {
        const { due, arrival, data } = pending[0];
        const now = performance.now();
        if (now < due) {
          timer = setTimeout(send, Math.ceil(due - now));
          return;
        }
        pending.shift();
        this.holds.push(now - arrival);
        to.write(data);
      }
    };
    const enqueue = (data: Buffer) => {
      const arrival = performance.now();
      // TCP ordering wins when a later chunk draws a shorter delay.
      const due = Math.max(pending.at(-1)?.due ?? 0, arrival + base + jitter * (2 * roll() - 1));
      pending.push({ due, arrival, data });
      if (!timer) send();
    };
    from.on('data', enqueue);
    this.cancel.push(() => {
      from.off('data', enqueue);
      clearTimeout(timer);
      pending.length = 0;
    });
  }
  close() {
    if (this.server.listening) this.server.close();
    for (const stop of this.cancel.splice(0)) stop();
    for (const socket of this.sockets) if (!socket.destroyed) socket.destroy();
  }
}
