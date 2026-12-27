import type { Recipe, Transient } from './transient';

/** Primer, gas expansion, muzzle crack and pressure tail. Metallic cycling
 * happens on the action's own timing, separate from the pressure envelope. */
function blast(s: Transient, at: number, power: number, body: number, life: number, crack = 1) {
  s.noise(6180, 2760, 0.015, 0.83 * power * crack, at, 0.00012);
  s.noise(2870, 1030, 0.076 * life, 0.62 * power * crack, at + 0.001, 0.00022);
  s.noise(1180, 196, 0.157 * life, 0.76 * power, at + 0.002, 0.001);
  s.noise(body * 2.7, body * 0.66, 0.225 * life, 0.75 * power, at + 0.002, 0.0016, 2.1);
  s.mode(body * 2.85, body * 0.63, 0.154 * life, 0.58 * power, at, 0.0007, 0.62);
  s.mode(body * 1.17, body * 0.42, 0.214 * life, 0.39 * power, at + 0.002, 0.0022);
  s.noise(1030, 248, 0.327 * life, 0.23 * power, at + 0.022, 0.009);
}

function rifle(s: Transient) {
  blast(s, 0, 1.08, 131, 0.94);
  s.latch(0.053, 0.38, 0.89);
  s.noise(1570, 415, 0.311, 0.24, 0.066, 0.008);
  s.clang(0.094, 1451, 0.159, 0.068);
  s.noise(677, 197, 0.417, 0.113, 0.147, 0.021);
  s.reflect(0.27);
}
function scatter(s: Transient, slug: boolean) {
  blast(s, 0, 1.56, 86, 1.64, slug ? 0.93 : 1.28);
  if (!slug) {
    for (let i = 0; i < 5; i++) {
      const t = 0.005 + i * 0.005;
      s.noise(3960, 724, 0.127, 0.44, t, 0.00043);
    }
    s.noise(2400, 405, 0.321, 0.42, 0.019, 0.008);
  } else {
    s.mode(586, 164, 0.29, 0.24, 0.021, 0.006, 1.4);
    s.noise(316, 104, 0.4, 0.45, 0.054, 0.007);
  }
  // Manually cycled fore-end, extraction and closing stroke.
  s.noise(264, 88, 0.47, 0.39, 0.039, 0.018);
  s.noise(947, 2730, 0.142, 0.39, 0.265, 0.021);
  s.latch(0.321, 0.56, 1.48);
  s.noise(2600, 730, 0.116, 0.26, 0.413, 0.013);
  s.latch(0.452, 0.69, 1.19);
  s.clang(0.537, 2372, 0.149, 0.059);
  s.reflect(0.28);
}
function longGun(s: Transient, rail: boolean) {
  blast(s, 0, 1.39, 116, 1.24, 1.45);
  s.noise(7220, 1110, 0.138, 0.61, 0.014, 0.0003);
  s.sweep(2451, 562, 90, 0.393, 0.302, 0.014, 0.013);
  // The sonic crack returns a moment after the muzzle report.
  s.noise(2600, 381, 0.234, 0.42, 0.101, 0.002);
  s.noise(760, 99, 0.838, 0.36, 0.118, 0.021);
  s.noise(283, 78, 0.65, 0.48, 0.018, 0.023);
  s.noise(1960, 177, 1.04, 0.21, 0.201, 0.054);
  if (rail) {
    s.mode(3150, 354, 0.23, 0.29, 0.01, 0.002, 2.7);
    s.mode(1210, 118, 0.283, 0.34, 0.013, 0.003, 2.8);
    s.noise(8490, 1320, 0.326, 0.32, 0.026, 0.009);
    s.sweep(5300, 316, 62, 0.29, 0.42, 0.046, 0.014);
    s.debris(0.045, 12, 0.117, 0.17);
  } else {
    s.mode(2630, 836, 0.194, 0.14, 0.011, 0.004, 0.35);
    s.clang(0.056, 1216, 0.311, 0.081);
  }
  s.latch(0.396, 0.38, 1.36);
  s.noise(2330, 870, 0.125, 0.23, 0.449, 0.008);
  s.clang(0.581, 2370, 0.26, 0.075);
  s.latch(0.773, 0.46, 1.3);
  s.reflect(0.37);
}
function rotary(s: Transient, overdrive: boolean) {
  blast(s, 0, overdrive ? 0.84 : 0.91, overdrive ? 159 : 129, overdrive ? 0.46 : 0.56, 0.83);
  s.latch(0.027, 0.24, 0.84);
  s.mode(87, overdrive ? 218 : 146, 0.159, 0.13, 0, 0.016, 1.73);
  s.sweep(463, 187, 51, 0.248, 0.18, 0.013, 0.031);
  if (overdrive) s.noise(850, 2780, 0.108, 0.19, 0.018, 0.031);
  s.reflect(0.18);
}
function rocket(s: Transient, barrage: boolean) {
  const count = barrage ? 3 : 1;
  for (let i = 0; i < count; i++) {
    const t = i * 0.067;
    const power = barrage ? 0.73 : 1;
    s.latch(t, 0.42, 1.66);
    blast(s, t + 0.005, power, 76, barrage ? 0.8 : 1.22, 0.52);
    s.noise(354, 1820, 0.32, 0.61 * power, t + 0.04, 0.055);
    s.noise(1530, 233, 0.72, 0.38 * power, t + 0.11, 0.014);
    s.mode(268 - i * 31, 87, 0.57, 0.13 * power, t + 0.065, 0.056, 0.83);
    s.sweep(729 - i * 23, 183, 74, 0.648, 0.267 * power, t + 0.107, 0.089);
  }
  s.reflect(0.24);
}

function bow(s: Transient, at: number, level: number) {
  s.noise(4700, 1340, 0.027, 0.59 * level, at);
  s.mode(196, 159, 0.328, 0.29 * level, at, 0.0011, 0.61);
  s.mode(542, 475, 0.207, 0.178 * level, at + 0.002, 0.0009, 0.41);
  s.sweep(941, 741, 26, 0.231, 0.127 * level, at + 0.012);
  s.sweep(2040, 2837, 184, 0.26, 0.21 * level, at + 0.054, 0.063);
  s.mode(1730, 1408, 0.152, 0.115 * level, at + 0.003);
  s.noise(770, 280, 0.106, 0.31 * level, at + 0.009);
  s.noise(2270, 7160, 0.222, 0.23 * level, at + 0.038, 0.022, 1.48);
  s.noise(659, 138, 0.317, 0.24 * level, at + 0.031, 0.025);
}
function crossbow(s: Transient, explosive: boolean) {
  s.latch(0, 0.62);
  bow(s, 0.012, 0.88);
  s.clang(0.014, 573, 0.153, 0.16);
  s.latch(0.123, 0.28, 0.88);
  if (explosive) {
    s.noise(1290, 430, 0.289, 0.39, 0.011, 0.007);
    s.debris(0.018, 14, 0.121, 0.135, 1.33);
  }
}
function arc(s: Transient, at: number, end: number, strength: number) {
  s.noise(870, 4260, 0.121, strength * 0.43, at, 0.002);
  s.sweep(3220, end + 340, 81, 0.206, 0.35 * strength, at + 0.013);
  s.sweep(270, 2180, 64, 0.184, 0.26 * strength, at + 0.019, 0.038);
  s.mode(890, end, 0.164, 0.16 * strength, at, 0.001, 3);
  s.mode(1420, end * 1.41, 0.092, 0.14 * strength, at, 0.002, 1.8);
  for (let i = 0; i < 14; i++) {
    const t = at + s.random() ** 2 * 0.121;
    s.noise(1510 + s.random() * 4970, 827, 0.009 + s.random() * 0.02, 0.3 * strength, t, 0.0001);
  }
}
function orb(s: Transient) {
  // A glass ferrule snaps, then releases a rolling pressure wave. The icy
  // fragments scatter outward while the vortex drops away from the caster.
  s.clang(0, 1302, 0.414, 0.16);
  s.clang(0.019, 1857, 0.492, 0.111);
  s.mode(369, 64, 0.436, 0.32, 0.003, 0.016, 0.72);
  s.mode(203, 1114, 0.141, 0.162, 0.007, 0.042, 0.8);
  s.sweep(208, 1412, 41, 0.224, 0.35, 0, 0.064);
  s.sweep(1172, 196, 26, 0.427, 0.34, 0.035, 0.049);
  s.sweep(2518, 314, 79, 0.541, 0.235, 0.068, 0.035);
  s.noise(146, 837, 0.268, 0.37, 0, 0.021);
  s.noise(3630, 431, 0.335, 0.28, 0.018, 0.038);
  s.noise(1183, 208, 0.612, 0.24, 0.121, 0.057, 1.56);
  s.debris(0.048, 20, 0.231, 0.144, 1.21);
  for (let i = 0; i < 9; i++) {
    const time = 0.052 + s.random() ** 1.5 * 0.425;
    const frequency = 1290 + s.random() * 2570;
    const energy = 0.106 * (1 - time);
    s.sweep(frequency, frequency * 0.81, 31, 0.281, energy, time, 0.027);
    s.mode(frequency, frequency * 0.94, 0.176, energy * 0.83, time, 0.002, 0.52);
  }
  s.reflect(0.33);
}

/** Air cuts precede actual contact, which has its own confirmed sample. */
function swing(s: Transient, life: number, size: number, metal: number, lag = 0) {
  s.noise(290 / size, 1270 / size, life * 0.74, 0.46, lag, life * 0.18);
  s.noise(845 / size, 187 / size, life, 0.53, lag + life * 0.052, life * 0.142);
  s.noise(5110 / size, 930 / size, life * 0.73, 0.24, lag + life * 0.087, life * 0.105);
  s.mode(245 / size, 75 / size, life * 0.89, 0.24, lag + life * 0.091, life * 0.074, 0.95);
  if (metal > 0) {
    s.clang(lag + life * 0.098, 1168 / size, life * 0.93, metal * 0.147);
    s.sweep(1372 / size, 307 / size, 96, life * 0.72, 0.22 * metal, lag + life * 0.13, life * 0.071);
  }
  if (size > 1) s.noise(180, 79, life * 0.57, 0.32, lag + life * 0.174, 0.019);
}
function slam(s: Transient) {
  s.noise(677, 148, 0.371, 0.62, 0.092, 0.009);
  s.mode(128, 41, 0.44, 0.42, 0.079, 0.005, 1.32);
  s.debris(0.11, 21, 0.323, 0.21, 0.41);
  s.reflect(0.23);
}

export const weaponTimbres = {
  rifle,
  // Burst spacing is short enough for even a fully charged salvo to finish
  // before the next trigger. The mixer schedules the actual pellet count.
  burstRound: (s) => {
    blast(s, 0, 0.94, 147, 0.62);
    s.latch(0.018, 0.23);
    s.reflect(0.22);
  },
  shotgun: (s) => scatter(s, false),
  slug: (s) => scatter(s, true),
  sniper: (s) => longGun(s, false),
  rail: (s) => longGun(s, true),
  minigun: (s) => rotary(s, false),
  overdrive: (s) => rotary(s, true),
  rocket: (s) => rocket(s, false),
  barrage: (s) => rocket(s, true),
  bow: (s) => bow(s, 0, 1.06),
  volley: (s) => {
    bow(s, 0, 1);
    s.noise(1014, 5182, 0.517, 0.29, 0.027, 0.089);
    s.debris(0.056, 13, 0.193, 0.093);
  },
  crossbow: (s) => crossbow(s, false),
  bolt: (s) => crossbow(s, true),
  orb,
  channel: (s) => {
    s.mode(157, 145, 0.343, 0.191, 0, 0.018, 1.47);
    s.sweep(393, 632, 38, 0.357, 0.197, 0, 0.055);
    s.sweep(991, 683, 84, 0.382, 0.142, 0.031, 0.062);
    s.sweep(1517, 2741, 68, 0.319, 0.142, 0.013, 0.051);
    s.noise(1740, 2710, 0.295, 0.165, 0, 0.036);
    s.noise(497, 130, 0.339, 0.193, 0.027, 0.035);
    s.debris(0.004, 16, 0.214, 0.108, 0.96);
  },
  wand: (s) => {
    arc(s, 0, 129, 1.08);
    s.mode(249, 79, 0.183, 0.29, 0.004);
    s.reflect(0.16);
  },
  nova: (s) => {
    arc(s, 0, 2050, 0.87);
    arc(s, 0.071, 761, 1);
    s.mode(171, 59, 0.402, 0.38, 0, 0.004, 0.88);
    s.sweep(1260, 217, 47, 0.51, 0.311, 0.081, 0.038);
    s.debris(0.097, 23, 0.351, 0.176, 1.56);
    s.reflect(0.27);
  },
  greatsword: (s) => swing(s, 0.425, 1.25, 1.14),
  cleave: (s) => {
    swing(s, 0.436, 1.26, 1);
    slam(s);
  },
  daggers: (s) => swing(s, 0.139, 0.66, 0.79),
  shadow: (s) => {
    swing(s, 0.195, 0.68, 0.78);
    swing(s, 0.172, 0.93, 0.99, 0.058);
    s.noise(178, 1260, 0.36, 0.41, 0, 0.018);
  },
  scythe: (s) => {
    swing(s, 0.367, 0.97, 0.84);
    s.mode(1250, 328, 0.318, 0.108, 0.029, 0.022, 0.74);
  },
  reap: (s) => {
    swing(s, 0.52, 1.02, 0.82);
    s.mode(203, 649, 0.483, 0.189, 0.031, 0.057, 1.16);
    s.noise(332, 1882, 0.51, 0.23, 0.106, 0.176);
  },
  hammer: (s) => {
    swing(s, 0.442, 1.64, 0);
    s.latch(0.014, 0.25, 1.88);
  },
  quake: (s) => {
    swing(s, 0.413, 1.72, 0.39);
    slam(s);
  },
  sword: (s) => swing(s, 0.258, 0.94, 1.2),
  block: (s) => {
    s.clang(0, 421, 0.383, 0.18);
    s.latch(0.021, 0.39, 1.71);
    s.noise(576, 142, 0.28, 0.45);
  },
  grenade: (s) => {
    blast(s, 0, 0.95, 76, 0.92, 0.31);
    s.mode(318, 119, 0.195, 0.21, 0.027, 0.002, 1.21);
    s.latch(0.12, 0.43, 1.34);
    s.reflect(0.23);
  },
  remote: (s) => {
    s.latch(0, 0.42, 0.83);
    s.noise(1925, 5730, 0.076, 0.19, 0.018);
  },
  tension: (s) => {
    s.noise(519, 1690, 0.382, 0.22, 0, 0.057, 1.39);
    for (let i = 0; i < 8; i++) s.mode(405 + i * 31, 357 + i * 12, 0.035, 0.117, 0.023 * i, 0.001, 1.41);
  },
  charge: (s) => {
    s.latch(0, 0.34);
    s.mode(103, 413, 0.481, 0.14, 0.009, 0.042, 2.96);
    s.noise(420, 2771, 0.549, 0.263, 0.027, 0.085);
  },
  eject: (s) => {
    s.latch(0, 0.45);
    s.noise(2410, 476, 0.182, 0.25, 0.046, 0.012);
    s.latch(0.149, 0.38, 1.38);
  },
  shells: (s) => {
    s.latch(0, 0.39, 1.3);
    s.clang(0.055, 1830, 0.147, 0.091);
    s.noise(770, 212, 0.185, 0.18, 0.13);
    s.latch(0.154, 0.4, 0.91);
  },
  windlass: (s) => {
    s.noise(725, 1335, 0.361, 0.184, 0, 0.052, 1.45);
    for (let n = 0; n < 6; n++) s.latch(n * 0.037, 0.244, 1.02 - 0.037 * n);
  },
  battery: (s) => {
    s.latch(0, 0.36, 1.74);
    s.noise(351, 1170, 0.264, 0.289, 0.04, 0.026);
    s.clang(0.17, 636, 0.241, 0.136);
  },
  chamber: (s) => {
    s.latch(0, 0.59, 1.12);
    s.noise(612, 179, 0.137, 0.33, 0.008);
    s.mode(179, 87, 0.109, 0.24, 0.008, 0.003, 0.83);
  },
} satisfies Record<string, Recipe>;

export const primary = [
  'rifle',
  'shotgun',
  'sniper',
  'minigun',
  'rocket',
  'bow',
  'crossbow',
  'orb',
  'wand',
  'greatsword',
  'daggers',
  'scythe',
  'hammer',
  'sword',
  'grenade',
] as const;
export const alternate = [
  'burstRound',
  'slug',
  'rail',
  'overdrive',
  'barrage',
  'volley',
  'bolt',
  'channel',
  'nova',
  'cleave',
  'shadow',
  'reap',
  'quake',
  'block',
  'remote',
] as const;
export function reloadCue(id: number) {
  if (id === 1 || id === 14) return 'shells';
  if (id === 6) return 'windlass';
  if (id === 3 || id === 4) return 'battery';
  return 'eject';
}
