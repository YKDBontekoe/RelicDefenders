import { renderSample, samples, variations } from './weaponBank';

// Transfer one clip at a time, giving every sound a first take before
// generating the second variation.
const port = globalThis as unknown as MessagePort;
for (let i = 0; i < variations; i++)
  for (const name of samples) {
    const wave = renderSample(name, i);
    port.postMessage(wave, [wave.data.buffer]);
  }
port.postMessage(null);
