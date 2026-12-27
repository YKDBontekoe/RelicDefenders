import { effect, signal } from '@preact/signals';
import { tiers, previewLoot } from '../../../packages/progression';
import type { Drop, Player, Snapshot } from '../../../packages/sim/types';
import { localPlayer, party, pocket, profile, snap } from '../store';
import { settings } from '../settings';
import { scene } from './prediction';
import { heroLines, recorded } from './lines';
import { Ensemble, soundtrack, transition } from './soundtrack';
import { Foley, footfall, soundFor, spatial, weaponCue, type Cue } from './audioEffects';

const hasTake = new Set(recorded);
export const caption = signal('');
let captionTimer = 0,
  blockingUntil = 0;
function subtitle(message: string, seconds: number, important = false) {
  const now = performance.now();
  if (!settings.peek().captions || (!important && now < blockingUntil)) return;
  if (important) blockingUntil = now + seconds * 1000;
  clearTimeout(captionTimer);
  caption.value = message;
  captionTimer = window.setTimeout(() => (caption.value = ''), seconds * 1000);
}

function channel(c: AudioContext, into: AudioNode) {
  const g = c.createGain();
  g.connect(into);
  return g;
}
class Sound {
  readonly c = new AudioContext({ latencyHint: 'interactive' });
  private readonly limiter = this.c.createDynamicsCompressor();
  private readonly master = channel(this.c, this.limiter);
  private readonly music = channel(this.c, this.master);
  private readonly base = channel(this.c, this.music);
  private readonly dialogue = channel(this.c, this.master);
  private readonly effects = channel(this.c, this.master);
  private readonly field = channel(this.c, this.effects);
  private readonly ambience = channel(this.c, this.field);
  private readonly score = new Ensemble(this.c, this.base, this.ambience);
  readonly foley = new Foley(this.c, this.field, this.effects);
  private generation = 0;
  private speaking?: AudioBufferSourceNode;
  private volumes = '';
  private plan = '';
  private inside = false;
  constructor() {
    this.limiter.threshold.value = -10;
    this.limiter.ratio.value = 7;
    this.limiter.attack.value = 0.004;
    this.limiter.release.value = 0.15;
    this.limiter.connect(this.c.destination);
    this.master.gain.value = 0;
    this.refresh();
  }
  refresh(opt = settings.peek(), home = party.peek()?.home?.home.music ?? 0) {
    const s = snap.peek();
    const signature = [opt.master, opt.music, opt.dialogue, opt.effects, opt.mute, document.hidden].join('/');
    if (this.volumes !== signature) {
      this.volumes = signature;
      const now = this.c.currentTime;
      transition(this.master.gain, opt.mute || document.hidden ? 0 : opt.master * 0.01, now, 0.04);
      transition(this.music.gain, opt.music * 0.01, now);
      transition(this.effects.gain, opt.effects * 0.01, now);
      transition(this.dialogue.gain, opt.dialogue * 0.01, now);
    }
    const inside = s?.phase === 'fortress';
    if (inside !== this.inside) {
      this.inside = inside;
      this.foley.reverb(inside);
    }
    if (opt.mute || document.hidden || !opt.master) return;
    const mix = soundtrack(s, home);
    const key = JSON.stringify(mix);
    if (this.plan !== key) {
      this.score.update(mix);
      this.plan = key;
    }
  }
  priority() {
    const now = this.c.currentTime;
    for (const node of [this.field, this.base]) {
      transition(node.gain, 0.38, now, 0.036);
      node.gain.setTargetAtTime(1, now + 0.48, 0.19);
    }
  }
  silence() {
    this.generation++;
    if (this.speaking) {
      this.speaking.stop();
      this.speaking = undefined;
    }
  }
  async speech(id: string) {
    this.silence();
    if (!hasTake.has(id) || settings.peek().mute || document.hidden || !settings.peek().dialogue) return;
    const token = this.generation;
    const response = await fetch('/voices/' + id + '.mp3');
    if (!response.ok || token !== this.generation) return;
    const sample = await this.c.decodeAudioData(await response.arrayBuffer());
    if (token !== this.generation) return;
    const line = this.c.createBufferSource();
    line.buffer = sample;
    line.connect(this.dialogue);
    this.speaking = line;
    line.onended = () => {
      if (this.speaking === line) this.speaking = undefined;
      line.disconnect();
    };
    line.start();
    this.priority();
  }
}

let player: Sound | undefined;
function speak(id: string) {
  void player?.speech(id).catch(() => {});
}
export function residentLine(index: number, topic: number) {
  speak('resident' + index + '-' + (topic + 1));
  return () => player?.silence();
}
export function voicePreview(index: number) {
  speak('hero' + index + '-0');
}
function heroVoice(p: Player, line: number) {
  const h = p.deck[p.active];
  subtitle(h.name + '   ·   ' + heroLines[line], 2.65, true);
  speak('hero' + (h.appearance?.voice ?? 0) + '-' + line);
}

/** Process each confirmed tick once. A keyframe on rejoin sets a baseline
 * instead of replaying the room's existing effects and private loot. */
class Listener {
  private past?: Snapshot;
  private footsteps = new Map<string, number>();
  private drops = new Set<string>();
  private lastThreat = -400;
  private lastHit = 0;
  private lastTell = -150;
  private voiced = -300;
  private highest = 0;
  update(s?: Snapshot) {
    const old = this.past;
    this.past = s;
    if (!s || old?.config.runId !== s.config.runId || s.map !== old.map || s.tick < old.tick) {
      this.footsteps.clear();
      this.drops.clear();
      this.lastThreat = this.voiced = -400;
      this.lastTell = -150;
      this.highest = 0;
      this.lastHit = 0;
      caption.value = '';
      blockingUntil = 0;
      if (!s) {
        player?.silence();
        return;
      }
      for (const fx of s.effects) this.highest = Math.max(this.highest, fx.id);
      for (const d of pocket.peek()?.drops ?? []) this.drops.add(d.loot.id);
      return;
    }
    if (s.tick === old.tick) return;
    const listener = localPlayer(s);
    if (!listener) return;
    const current = listener.deck[listener.active];
    const ox = localPlayer(old);
    const previous = ox?.deck[ox.active];
    const sound = settings.peek().effects && !settings.peek().mute ? player?.foley : undefined;
    const play = (cue: Cue, volume = 1, pan = 0, rate = 1, urgent = false) =>
      sound?.play(cue, volume, pan, rate, urgent);
    const say = (index: number) => {
      if (s.tick - this.voiced < 100 && index < 4) return;
      this.voiced = s.tick;
      heroVoice(listener, index);
    };
    if (s.phase !== old.phase) {
      if (s.phase === 'combat') say(0);
      if (s.phase === 'victory') say(4);
      if (s.phase === 'defeat') say(5);
    }
    if (s.bossIntro > 0 && old.bossIntro === 0) {
      say(3);
      play('warning', 0.83, 0, 0.7, true);
    }
    if (s.objectives.some((o) => o.hit > 0) && s.tick - this.lastThreat > 180) {
      this.lastThreat = s.tick;
      say(1);
      player?.priority();
      play('warning', 1, 0, 1, true);
    }
    if (current.id === previous?.id) {
      if (
        current.fire > Math.max(0, previous.fire - (s.tick - old.tick)) ||
        current.ammo[current.weapon] < previous.ammo[current.weapon]
      ) {
        play(weaponCue(current.weapons[current.weapon]), 0.84);
      }
      if (current.reload > 0 && !previous.reload) play('metal', 0.85);
      if (current.hp < previous.hp && s.tick - this.lastHit >= 7) {
        this.lastHit = s.tick;
        play('hit', 1.22, 0, 0.71);
      }
      if (current.cooldowns.some((v, i) => v > previous.cooldowns[i])) play('magic', 0.84, 0, 0.7);
    }
    if (
      old.players.some((p) => p.state === 'down' && p.id !== listener.id) &&
      s.reports[listener.id]?.revives > old.reports[listener.id]?.revives
    )
      say(2);
    if (s.signals.at(-1)?.end !== old.signals.at(-1)?.end && s.signals.length) play('signal');
    if (
      s.towers.length > old.towers.length ||
      s.towers.some((t, i) => t.owner === listener.id && t.tier > (old.towers[i]?.tier ?? 0))
    )
      play('build', 0.8);
    // Step cadence follows distance, so changing a movement-speed stat also changes the gait.
    for (const p of s.players) {
      const loc = spatial(listener, p);
      if (!p.connected || p.state !== 'alive' || loc.volume < 0.085 || !p.grounded) continue;
      const metres =
        (this.footsteps.get(p.id) ?? 0) + (Math.hypot(p.vx, p.vz) * Math.min(3, s.tick - old.tick)) / 30;
      this.footsteps.set(p.id, metres % 1.78);
      if (metres >= 1.78) play(footfall(p, scene(s)), loc.volume * (p === listener ? 0.61 : 0.38), loc.pan);
    }
    const priorId = this.highest;
    let budget = 6;
    for (const fx of s.effects) {
      if (fx.id <= priorId) continue;
      this.highest = Math.max(this.highest, fx.id);
      if (s.tick - fx.start > 6) continue;
      const cue = soundFor(fx);
      if (!cue) continue;
      const urgent = cue === 'telegraph' || fx.kind === 'revive';
      if (budget <= 0 && !urgent) continue;
      const loc = spatial(listener, fx);
      if (cue === 'telegraph' && loc.volume > 0.26 && s.tick - this.lastTell >= 46) {
        this.lastTell = s.tick;
        subtitle(fx.text || 'Incoming attack', 1.1);
        player?.priority();
      }
      if (loc.volume < 0.03 && !urgent) continue;
      // The first-person weapon response was already played above.
      if (fx.owner === listener.id && (fx.kind === 'shot' || fx.kind === 'strike') && loc.volume > 0.88)
        continue;
      const gain = urgent
        ? Math.max(0.22, loc.volume)
        : loc.volume * (fx.owner === listener.id ? 0.52 : 0.37);
      play(cue, gain, loc.pan, 1 + fx.element * 0.035, urgent);
      budget--;
    }
  }
  loot(drops: Drop[]) {
    const p = profile.peek(),
      s = this.past;
    if (!s || !p) return;
    let best = -1;
    for (const d of drops) {
      if (this.drops.has(d.loot.id)) continue;
      this.drops.add(d.loot.id);
      best = Math.max(best, previewLoot(p, d.loot, s.config.difficulty).tier);
    }
    if (this.drops.size > 256) this.drops = new Set(drops.map((d) => d.loot.id));
    if (best >= 0) {
      player?.foley.play('treasure', 0.54 + 0.062 * best, 0, 0.66 + 0.143 * best);
      if (best >= 4) subtitle(tiers[best].name + ' gear dropped', 1.9);
    }
  }
}
export function setupAudio() {
  const session = new Listener();
  const resume = () => {
    if (!window.AudioContext || document.hidden) return;
    try {
      player ??= new Sound();
      player.refresh();
      if (player.c.state === 'suspended') void player.c.resume().catch(() => {});
    } catch {
      /* Captions and controls keep working when no output device is available. */
    }
  };
  window.addEventListener('keydown', resume, { capture: true });
  window.addEventListener('pointerdown', resume, { capture: true });
  document.addEventListener(
    'click',
    (e) => {
      if (e.target instanceof Element && e.target.closest('button:not(:disabled)'))
        player?.foley.play('click');
    },
    true,
  );
  document.addEventListener('visibilitychange', () => {
    player?.refresh();
    if (document.hidden) player?.silence();
  });
  effect(() => {
    const s = snap.value;
    const preferences = settings.value,
      home = party.value?.home?.home.music;
    player?.refresh(preferences, home);
    session.update(s);
  });
  effect(() => session.loot(pocket.value?.drops ?? []));
}
