import { soundscape } from './realmSounds';

const port = globalThis as unknown as MessagePort;
port.onmessage = ({ data }: MessageEvent<number>) => {
  const samples = soundscape(data);
  port.postMessage(samples, [samples.buffer]);
};
