import { effect, signal } from '@preact/signals';
import { tiers, previewLoot } from '../../../packages/progression';
import { milestonesBetween } from '../../../packages/progression/skills';
import type { Drop, Input, Player, Rise, Snapshot } from '../../../packages/sim/types';
import { TriggerQueue } from './trigger';
import { describeRise, newRise } from './rises';
import { graphics, localPlayer, moved, notices, settled, page, party, pocket, profile, snap } from '../store';
import { defenses, twists } from '../../../packages/content';
import { settings } from '../settings';
import { scene } from './prediction';
import { courtyardSound } from './courtyardSound';
import { villageSound } from './villageSound';
import { streetScene } from './street';
import { heroLines, recorded } from './lines';
import { forecast, lightning } from '../render/world/stormFront';
import { battleHeat } from '../render/world/battleHeat';
import { Ensemble, Momentum, soundtrack, transition, upcoming } from './soundtrack';
import { soundFile } from './soundFile';
import { Foley, footfall, soundFor, spatial, type Cue } from './audioEffects';
import { contactMix, shotMix, triggerMix } from './combatMix';
import { DefenseSound } from './defenseSound';
import { MovementSound } from './movementSound';
import { passageSound, switchSounds } from './terrainSound';
import { pressCue, settledCue } from './menuSound';
import { reloadCue } from './weaponTimbres';
import { Atmosphere } from './atmosphere';
import { landmarkCues, landscape, siegeWeather, surroundings } from './surroundings';
import { menuRealms, type RealmEvent } from './realms';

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
  private readonly score = new Ensemble(this.c, this.base);
  private readonly momentum = new Momentum();
  private readonly atmosphere = new Atmosphere(this.c, this.ambience);
  readonly foley = new Foley(this.c, this.field, this.effects);
  private generation = 0;
  private speaking?: AudioBufferSourceNode;
  private volumes = '';
  private plan = '';
  private inside = false;
  private struck = -1;
  constructor() {
    this.limiter.threshold.value = -8;
    this.limiter.ratio.value = 7;
    // Let the first milliseconds of a shot or hit through before holding the level down.
    this.limiter.attack.value = 0.008;
    this.limiter.release.value = 0.15;
    this.limiter.connect(this.c.destination);
    this.master.gain.value = 0;
    this.refresh();
  }
  private levels(opt: typeof settings.value) {
    const signature = [opt.master, opt.music, opt.dialogue, opt.effects, opt.mute, document.hidden].join('/');
    if (this.volumes !== signature) {
      this.volumes = signature;
      if (opt.mute || document.hidden || !opt.master || !opt.effects) this.foley.weapons.clear();
      const now = this.c.currentTime;
      transition(this.master.gain, opt.mute || document.hidden ? 0 : opt.master * 0.01, now, 0.04);
      transition(this.music.gain, opt.music * 0.01, now);
      transition(this.effects.gain, opt.effects * 0.01, now);
      transition(this.dialogue.gain, opt.dialogue * 0.01, now);
    }
  }
  refresh(opt = settings.peek(), home = party.peek()?.home?.home, screen = page.peek()) {
    const s = snap.peek();
    this.levels(opt);
    const inside = s?.phase === 'fortress';
    if (inside !== this.inside) {
      this.inside = inside;
      this.foley.reverb(inside);
    }
    const silent = opt.mute || document.hidden || !opt.master;
    const menu = !s && (screen === 'login' || screen === 'camp');
    if (silent || !opt.effects) this.atmosphere.update();
    else if (menu) this.atmosphere.update(landscape(menuRealms.selected));
    else this.outdoors(s, home?.weather);
    if (silent) {
      if (this.plan) {
        this.score.update({});
        this.plan = '';
        this.silence();
      }
      return;
    }
    let heat = 0;
    if (s?.phase === 'combat') heat = this.momentum.follow(battleHeat(s), this.c.currentTime);
    else this.momentum.rest();
    const mix = soundtrack(s, home?.music, heat);
    const key = JSON.stringify(mix);
    if (this.plan !== key) {
      this.score.update(mix);
      this.plan = key;
    }
    if (opt.music) this.score.warm(upcoming(s));
  }
  private outdoors(s: Snapshot | undefined, weather?: number) {
    this.atmosphere.update(s && surroundings(s, localPlayer(s), weather));
    if (s) this.thunder(s);
  }
  /** Roll after the lightning in the sky. The gap grows with its distance. */
  private thunder(s: Snapshot) {
    const p = localPlayer(s);
    const weather = forecast(s, s.frontier && p ? siegeWeather(s.frontier, p) : []);
    const strike = lightning(s.config.seed, s.tick, weather);
    if (!strike || strike.at === this.struck) return;
    this.struck = strike.at;
    // A player who has just arrived or unmuted missed the flash.
    if (s.tick - strike.at < 15) void this.atmosphere.thunder(strike.delay, 0.95 - strike.delay * 0.2);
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
    if (
      !hasTake.has(id) ||
      !settings.peek().master ||
      settings.peek().mute ||
      document.hidden ||
      !settings.peek().dialogue
    )
      return;
    const token = this.generation;
    const response = await fetch(soundFile(`voices/${id}.mp3`), { signal: AbortSignal.timeout(12000) });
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
const triggers = new TriggerQueue();
function activeFoley() {
  const opt = settings.peek();
  return !document.hidden && opt.master && opt.effects && !opt.mute ? player?.foley : undefined;
}
export function realmSound(event: RealmEvent) {
  if (event.kind === 'travel') {
    player?.refresh();
    activeFoley()?.play('passage', 0.66);
  } else {
    activeFoley()?.play(landmarkCues[event.index], 0.65);
  }
}
export function soundInput(s: Snapshot, p: Player, cmd: Input) {
  const result = triggers.submit(s, p, cmd, pocket.peek());
  const weapons = activeFoley()?.weapons;
  if (result && weapons) {
    const hero = p.deck[p.active];
    if (result.kind === 'shot') weapons.release();
    for (const layer of triggerMix(result, hero.elements[hero.weapon])) weapons.emit(layer);
  }
  return result;
}
const body = new MovementSound();
let bodyRun = '';
/** Play the player's own movement from the frame that is about to be drawn. Takes milliseconds. */
export function movementSounds(s: Snapshot, dt: number) {
  const run = s.config.runId + '/' + s.map;
  if (run !== bodyRun) body.reset();
  bodyRun = run;
  const index = s.players.findIndex((p) => p.id === profile.peek()?.id);
  if (index < 0) return body.reset();
  const foley = activeFoley();
  body.sample(s.players[index], index, scene(s), dt / 1000, (cue, volume, pan, rate) =>
    foley?.play(cue, volume, pan, rate),
  );
}
function speak(id: string) {
  void player?.speech(id).catch(() => {});
}
export function residentLine(index: number, cue: number) {
  speak('resident' + index + '-' + cue);
  return () => player?.silence();
}
export function sealSound(cue: 'seal' | 'crack' | 'reveal', outcome = 0) {
  activeFoley()?.play(cue, 0.79, 0, cue === 'reveal' ? 0.61 + outcome * 0.112 : 1);
}
/** One chime per find on the mission report, higher for rarer gear. The last one rings out as a chord. */
export function lootSound(tier = 2, last = false) {
  const foley = activeFoley();
  if (!last) {
    foley?.play('treasure', 0.42, 0, 0.84 + tier * 0.09);
    return;
  }
  foley?.play('reveal', 0.7, 0, 0.72 + tier * 0.06);
  for (const [i, rate] of [1, 1.26, 1.5, 2].entries())
    window.setTimeout(() => activeFoley()?.play('treasure', 0.56, 0, rate), i * 80);
}
export function voicePreview(index: number) {
  speak('hero' + index + '-0');
}
function heroVoice(p: Player, line: number) {
  const h = p.deck[p.active];
  subtitle(h.name + '   ·   ' + heroLines[line], 2.65, true);
  speak('hero' + (h.appearance?.voice ?? 0) + '-' + line);
}

function sceneryCues(sound: Foley, listener: Player, old: Snapshot, s: Snapshot) {
  for (const p of graphics.peek()?.flushed() ?? []) {
    const { volume, pan } = spatial(listener, p);
    sound.play('wing', volume * 0.8, pan, 1.3);
  }
  if (s.state !== old.state || (old.liftStep != null && s.liftStep == null)) {
    for (const { cue, gain, pan, rate } of switchSounds(listener, old, s, scene(s)))
      sound.play(cue, gain, pan, rate);
  }
  if (s.frontier && old.frontier) {
    const door = passageSound(listener, old.frontier.holdings, s.frontier.holdings);
    if (door) sound.play(door.cue, door.gain, door.pan, door.rate);
    else if (!settings.peek().reducedMotion) {
      const work = villageSound(listener, old, s);
      if (work) sound.play(work.cue, work.gain, work.pan, work.rate);
    }
  }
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
  private readonly defenses = new DefenseSound();
  update(s?: Snapshot) {
    const old = this.past;
    this.past = s;
    if (
      !s ||
      old?.config.runId !== s.config.runId ||
      s.map !== old.map ||
      s.tick < old.tick ||
      s.tick - old.tick > 15
    ) {
      triggers.clear();
      player?.foley.weapons.clear();
      this.footsteps.clear();
      this.defenses.reset();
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
    const sound = activeFoley();
    const play = (cue: Cue, volume = 1, pan = 0, rate = 1, urgent = false) =>
      sound?.play(cue, volume, pan, rate, urgent);
    const say = (index: number) => {
      if (s.tick - this.voiced < 100 && index < 4) return;
      this.voiced = s.tick;
      heroVoice(listener, index);
    };
    if (sound) sceneryCues(sound, listener, old, s);
    if (s.phase !== old.phase) {
      if (s.phase === 'combat') say(0);
      if (s.phase === 'victory') say(4);
      if (s.phase === 'defeat') say(5);
    }
    if (s.bossIntro > 0 && old.bossIntro === 0) {
      say(3);
      play('warning', 0.83, 0, 0.7, true);
    }
    if (s.relic && s.relic.start !== old.relic?.start) relicFanfare(s.relic);
    levelSounds(old, s, listener);
    if (s.objectives.some((o) => o.hit > 0) && s.tick - this.lastThreat > 180) {
      this.lastThreat = s.tick;
      say(1);
      player?.priority();
      play('warning', 1, 0, 1, true);
    }
    const weapons = sound?.weapons;
    const shot = listener.lastShot;
    if (shot && shot.tick > old.tick && !triggers.consume(shot) && weapons && s.tick - shot.tick <= 6) {
      weapons.release();
      for (const layer of shotMix(shot, current.elements[current.weapon])) weapons.emit(layer);
    }
    if (current.id === previous?.id && current.weapon === previous.weapon) {
      if (current.reload > 0 && !previous.reload) {
        weapons?.release();
        weapons?.emit({
          sample: reloadCue(current.weapons[current.weapon]),
          gain: 0.74,
          pan: 0.16,
          rate: 1,
          priority: 2,
        });
      }
      if (
        !current.reload &&
        previous.reload > 0 &&
        current.ammo[current.weapon] > previous.ammo[current.weapon]
      ) {
        weapons?.emit({ sample: 'chamber', gain: 0.72, pan: 0.08, rate: 1, priority: 2 });
      }
    } else weapons?.release();
    if (current.id === previous?.id) {
      if (current.hp < previous.hp && s.tick - this.lastHit >= 7) {
        this.lastHit = s.tick;
        play('hit', 1.22, 0, 0.71);
      }
    }
    if (weapons)
      for (const layer of [
        ...contactMix(listener, s.effects, this.highest, s.tick),
        ...this.defenses.sample(listener, s, this.highest),
      ])
        weapons.emit(layer);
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
    // Teammates step by distance. The player's own steps follow the drawn legs in movementSounds.
    for (const p of s.players) {
      const loc = spatial(listener, p);
      if (
        weapons &&
        p !== listener &&
        p.connected &&
        p.lastShot &&
        p.lastShot.tick > old.tick &&
        s.tick - p.lastShot.tick <= 6
      ) {
        const h = p.deck[p.active];
        for (const layer of shotMix(p.lastShot, h.elements[h.weapon], loc)) weapons.emit(layer);
      }
      if (p !== listener) this.steps(p, loc, s, s.tick - old.tick, play);
    }
    if (
      sound &&
      s.phase === 'fortress' &&
      pocket.peek()?.talkingTo == null &&
      !settings.peek().reducedMotion
    ) {
      courtyardSound(
        old.tick,
        s,
        listener,
        scene(s),
        party.peek()?.home?.home.decor ?? [],
        streetScene(s),
        play,
      );
    }
    const priorId = this.highest;
    let budget = 6;
    for (const fx of s.effects) {
      if (fx.id <= priorId) continue;
      this.highest = Math.max(this.highest, fx.id);
      if (s.tick - fx.start > 6) continue;
      const cue = soundFor(fx, listener.id);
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
      if (fx.owner === listener.id && fx.kind === 'shield' && fx.radius === 1.35) continue;
      const gain = urgent
        ? Math.max(0.22, loc.volume)
        : loc.volume * (fx.owner === listener.id ? 0.52 : 0.37);
      play(cue, gain, loc.pan, 1 + fx.element * 0.035, urgent);
      budget--;
    }
  }
  private steps(
    p: Player,
    loc: ReturnType<typeof spatial>,
    s: Snapshot,
    ticks: number,
    play: (cue: Cue, volume: number, pan: number) => void,
  ) {
    if (!p.connected || p.state !== 'alive' || loc.volume < 0.085 || !p.grounded) return;
    const metres = (this.footsteps.get(p.id) ?? 0) + (Math.hypot(p.vx, p.vz) * Math.min(3, ticks)) / 30;
    this.footsteps.set(p.id, metres % 1.78);
    if (metres >= 1.78) play(footfall(p, scene(s)), loc.volume * 0.38, loc.pan);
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
      activeFoley()?.play('treasure', 0.54 + 0.062 * best, 0, 0.66 + 0.143 * best);
      if (best >= 4) subtitle(tiers[best].name + ' gear dropped', 1.9);
    }
  }
}
/** Rising chimes for a new prestige rank, over a deep bell when it is the player's own. */
export function prestigeSound(own: boolean) {
  if (own) sealSound('crack');
  const chime = (cue: Cue, delay: number, gain: number, rate: number) =>
    window.setTimeout(() => activeFoley()?.play(cue, own ? gain : gain * 0.6, 0, rate), delay);
  chime('bell', own ? 700 : 0, 0.9, 0.62);
  for (const [i, rate] of [0.75, 1, 1.26, 1.5].entries())
    chime('treasure', (own ? 760 : 80) + i * 150, 0.72, rate);
}
/** A rush of air, then a rising run over a bell on the burst. Every tenth level climbs further. */
function levelSound(gain: number, { gains }: Rise) {
  const play = (cue: Cue, delay: number, volume: number, rate: number) =>
    window.setTimeout(() => activeFoley()?.play(cue, volume * gain, 0, rate), delay);
  play('wind', 0, 0.8, 1.3);
  play('bell', 440, 0.7, 1);
  const notes = [1, 1.26, 1.5, 2];
  if (gains.some((g) => milestonesBetween(g.from, g.to) > 0)) notes.push(2.52, 3);
  for (const [i, rate] of notes.entries()) play('treasure', 440 + i * 95, 0.62, rate);
}
/** The player hears their own gain in full, and a teammate's from where it happens. */
function levelSounds(old: Snapshot, s: Snapshot, listener: Player) {
  for (const p of s.players) {
    const rise = newRise(old, s, p.id);
    if (!rise) continue;
    const own = p === listener;
    levelSound(own ? 1 : 0.35 * spatial(listener, p).volume, rise);
    const news = own && describeRise(p, rise);
    if (news) subtitle(news.name + ' reached level ' + news.to, 2.6);
  }
}
/** Two falling chimes and a caption for a named core. Everyone in the battle hears them. */
function relicFanfare({ finders, twist }: NonNullable<Snapshot['relic']>) {
  for (const [gain, rate] of [
    [1, 0.5],
    [0.8, 0.75],
  ])
    activeFoley()?.play('treasure', gain, 0, rate);
  subtitle(finders.map((f) => f.name).join(' and ') + ' found ' + twists[twist].name, 5, true);
}
/** Sound the player's own steps between screens and the changes that the server accepts or refuses. */
function menuSounds() {
  effect(() => {
    const step = moved.value;
    if (step) activeFoley()?.play(step.cue);
  });
  effect(() => {
    const cue = settled.value && settledCue(settled.value);
    if (cue) activeFoley()?.play(cue);
  });
  let heard = 0;
  effect(() => {
    const last = notices.value.at(-1);
    if (!last || last.id <= heard) return;
    heard = last.id;
    if (last.bad && page.peek() !== 'play') activeFoley()?.play('deny');
  });
}
export function setupAudio() {
  const session = new Listener();
  let core: 'none' | 'ground' | 'hand' = 'none';
  const resume = () => {
    if (!window.AudioContext || document.hidden) return;
    try {
      player ??= new Sound();
      player.refresh();
      // Safari reports 'interrupted' after a call or a locked screen.
      if (player.c.state !== 'running') void player.c.resume().catch(() => {});
    } catch {
      /* Captions and controls keep working when no output device is available. */
    }
  };
  // Browsers accept a touch as permission to play sound when the finger lifts, not when it lands.
  for (const gesture of ['keydown', 'pointerdown', 'pointerup', 'touchend'])
    window.addEventListener(gesture, resume, { capture: true, passive: true });
  document.addEventListener(
    'click',
    (e) => {
      const control =
        e.target instanceof Element && e.target.closest('button:not(:disabled),[role="option"]');
      if (!control) return;
      // Read the control now, because its own handler may remove it. A press that changes the screen
      // is heard as that step instead.
      const cue = pressCue(control),
        before = moved.peek();
      setTimeout(() => {
        if (moved.peek() === before) activeFoley()?.play(cue);
      });
    },
    true,
  );
  document.addEventListener('change', (e) => {
    if (e.target instanceof Element && e.target.matches('select,input[type="checkbox"],input[type="radio"]'))
      activeFoley()?.play('select');
  });
  menuSounds();
  document.addEventListener('visibilitychange', () => {
    player?.refresh();
    if (document.hidden) player?.silence();
  });
  effect(() => {
    const s = snap.value;
    const preferences = settings.value,
      home = party.value?.home?.home;
    player?.refresh(preferences, home, page.value);
    session.update(s);
  });
  effect(() => session.loot(pocket.value?.drops ?? []));
  effect(() => {
    const found = pocket.value?.core;
    const next = found ? (found.at ? 'ground' : 'hand') : 'none';
    if (next === core) return;
    if (next === 'ground') {
      activeFoley()?.play('treasure', 1, 0, 0.62);
      subtitle('A sealed ' + defenses[found!.kind].name + ' core dropped', 3, true);
    } else if (next === 'hand') activeFoley()?.play('treasure', 0.7, 0, 1.3);
    core = next;
  });
}
