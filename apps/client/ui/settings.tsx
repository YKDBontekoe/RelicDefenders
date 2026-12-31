import { VersionLink } from './patchNotes';
import { useState } from 'preact/hooks';
import {
  ArrowDownToLine,
  BookOpen,
  ChevronUp,
  ChevronsRight,
  ChevronsUp,
  CircleDot,
  Crosshair,
  Ellipsis,
  Eye,
  Gamepad2,
  Hand,
  Keyboard,
  LocateFixed,
  Monitor,
  Radar,
  RotateCcw,
  RotateCw,
  Scan,
  Shield,
  SlidersHorizontal,
  Volume2,
  Maximize,
  Check,
} from 'lucide-preact';
import {
  adjust,
  bindPad,
  cancelKey,
  defaults,
  defaultSettings as initial,
  gamepad,
  key,
  listening,
  names,
  pretty as prettyKey,
  padDefaults,
  padDraft,
  padActive,
  padLabels,
  settings,
  type Binding,
} from '../settings';
import { ask, back, go, graphics, profile, snap, user } from '../store';
import { canFullscreen, fullscreen, toggleFullscreen, touchUI } from '../play/touchViewport';
import { aspects, defaultHud, type HudAspect } from '../play/hudLayout';
import { Button, Head, Panel, Rule, Shell, Tabs } from './common';
import './settings.css';
const binds = Object.keys(defaults) as Binding[];
const pretty = (n: Binding) =>
  names[n] ?? n.slice(0, 1).toUpperCase() + n.slice(1).replace(/([A-Z0-9])/g, ' $1');
type Select<T> = {
  [K in keyof typeof initial]: (typeof initial)[K] extends T ? K : never;
}[keyof typeof initial];
function Toggle({ name, id }: { name: string; id: Select<boolean> }) {
  return (
    <label class="pref">
      <span>{name}</span>
      <input
        type="checkbox"
        checked={settings.value[id]}
        onChange={(e) => adjust({ [id]: e.currentTarget.checked })}
      />
    </label>
  );
}
function Range({
  name,
  id,
  from = 0,
  to = 100,
  step = 1,
  suffix = '%',
  factor = 1,
}: {
  name: string;
  id: Select<number>;
  from?: number;
  to?: number;
  step?: number;
  suffix?: string;
  factor?: number;
}) {
  const value = settings.value[id];
  return (
    <label class="pref slider">
      <span>{name}</span>
      <input
        aria-label={name}
        type="range"
        min={from}
        max={to}
        step={step}
        value={value}
        onInput={(e) => adjust({ [id]: e.currentTarget.valueAsNumber })}
      />
      <b>
        {(Math.round(value * factor * 100) / 100).toLocaleString('en-US')}
        {suffix}
      </b>
    </label>
  );
}
const groups = ['Graphics', 'Camera & controls', 'Interface', 'Audio', 'Keyboard & mouse', 'Controller'];
const icons = [Monitor, SlidersHorizontal, Eye, Volume2, Keyboard, Gamepad2];
function HudPreferences() {
  const p = settings.value;
  return (
    <>
      {' '}
      <Range name="HUD scale" id="hud" from={0.7} to={1.5} step={0.05} factor={100} />
      <label class="pref">
        HUD aspect ratio
        <select
          value={p.hudAspect}
          onChange={(e) => adjust({ hudAspect: e.currentTarget.value as HudAspect })}
        >
          {aspects.map((name) => (
            <option value={name}>{name}</option>
          ))}
        </select>
      </label>
      <Range name="Horizontal safe zone" id="safeX" to={10} />
      <Range name="Vertical safe zone" id="safeY" to={10} />
      <Toggle name="Minimap on left" id="minimapLeft" />
      <Button onClick={() => adjust(defaultHud)}>
        <RotateCcw /> Reset HUD
      </Button>
    </>
  );
}
function GraphicsPreferences() {
  const p = settings.value,
    s = graphics.value?.stats();
  return (
    <>
      <div class="row between">
        <div>
          <h3>WebGPU</h3>
          <small>
            {s ? s.adapter + ' · ' + s.width + ' × ' + s.height : 'Hardware acceleration required'}
          </small>
        </div>
        {canFullscreen.value && (
          <Button onClick={() => void toggleFullscreen()}>
            <Maximize />
            {fullscreen.value ? 'Exit fullscreen' : 'Fullscreen'}
          </Button>
        )}
      </div>
      <Range name="Render resolution" id="scale" from={0.5} to={2} step={0.05} factor={100} />
      <Toggle name="4× anti-aliasing" id="multisample" />
      <Toggle name="Show performance" id="showStats" />
      <p>
        4× anti-aliasing smooths edges. Turn it off or lower the resolution for a faster frame rate. At 100%,
        the game adapts to your screen density. The interface stays sharp.
      </p>
      <h3>Combat effects</h3>
      <label class="pref">
        Effect quality
        <select
          aria-label="Effect quality"
          value={p.lowEffects ? 'low' : p.effectQuality}
          disabled={p.lowEffects}
          onChange={(e) => adjust({ effectQuality: e.currentTarget.value as typeof p.effectQuality })}
        >
          <option value="auto">Auto</option>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
        </select>
      </label>
      <Toggle name="Reduced effects" id="lowEffects" />
      <Toggle name="Reduced motion" id="reducedMotion" />
      <Toggle name="Disable recoil shake" id="steady" />
      <Range name="Friendly effects" id="friendlyEffects" />
      <Range name="Particle density" id="particleDensity" />
      <Range name="Camera shake" id="cameraShake" />
      <Range name="Screen flash" id="screenFlash" />
      <Range name="Bloom" id="bloom" />
      <p>
        Auto adjusts detail to your frame rate. Reduced effects locks quality to Low. Reduced motion and
        Disable recoil shake both stop camera shake. Enemy warnings and essential attack shapes stay visible.
      </p>
    </>
  );
}

export function Settings() {
  const [tab, set] = useState(0),
    [filter, search] = useState('');
  const p = settings.value;
  const buttons = padLabels();
  const draft = padDraft.value;
  const reset = () => {
    padDraft.value = undefined;
    listening.value = undefined;
    if (tab === 4) adjust({ bindings: { ...defaults } });
    else if (tab === 5) adjust({ pad: padDefaults.slice(), layout: 'Auto', deadzone: 0.15, rumble: 100 });
    else
      ask(
        'Reset settings?',
        'Restore the default camera, audio, graphics, interface and controls on this device.',
        'Reset all',
        () => adjust({ ...initial }),
      );
  };
  return (
    <Shell title="Settings" class="dark systemScreen" panes={['Categories', groups[tab]]}>
      <Panel class="settingsNav">
        <nav class="stack scroll grow">
          {groups.map((label, i) => {
            const Icon = icons[i];
            return (
              <Button
                onClick={() => {
                  listening.value = undefined;
                  set(i);
                }}
                data-open-pane="1"
                aria-pressed={i === tab}
              >
                <Icon />
                {label}
              </Button>
            );
          })}
          <VersionLink />
        </nav>
        <Button onClick={() => go('help')}>
          <BookOpen />
          Field guide
        </Button>
        {user.value && !snap.value && <Button onClick={() => go('account')}>Account</Button>}
        <Button onClick={back} accent="gold" class="cta">
          <Check />
          Done
        </Button>
      </Panel>
      <Panel class={tab === 0 ? 'grow graphicsPrefs' : 'grow'}>
        <Head
          extra={
            <Button accent="bare" onClick={reset}>
              <RotateCcw />
              {tab >= 4 ? 'Reset bindings' : 'Reset all'}
            </Button>
          }
        >
          {groups[tab]}
        </Head>
        <Rule />
        <div class="scroll stack grow" key={tab}>
          {tab === 0 ? (
            <GraphicsPreferences />
          ) : tab === 1 ? (
            <>
              <Range name="Vertical field of view" id="fov" from={60} to={120} suffix="°" />
              <Range name="Camera distance" id="distance" from={1.8} to={9.5} step={0.1} suffix=" m" />
              <label class="pref">
                Shoulder
                <select
                  value={p.shoulder}
                  onChange={(e) => adjust({ shoulder: Number(e.currentTarget.value) as -1 | 0 | 1 })}
                >
                  <option value={-1}>Left</option>
                  <option value={0}>Centered</option>
                  <option value={1}>Right</option>
                </select>
              </label>
              <Range name="Camera smoothing" id="smoothing" from={0} to={1} step={0.05} factor={100} />
              <Range
                name="Horizontal sensitivity"
                id="sensitivity"
                from={0.05}
                to={3}
                step={0.05}
                factor={100}
              />
              <Range name="Vertical sensitivity" id="vertical" from={0.05} to={3} step={0.05} factor={100} />
              <Range
                name="Precision aim sensitivity"
                id="aimSensitivity"
                from={0.1}
                to={1.5}
                step={0.01}
                factor={100}
              />
              <Toggle name="Invert vertical axis" id="invert" />
              <Toggle name="Fixed camera" id="fixed" />
              <Toggle name="Auto-lock melee attacks" id="autoLock" />
              <Toggle name="Toggle sprint" id="toggleSprint" />
              <Toggle name="Toggle aim" id="toggleAim" />
            </>
          ) : tab === 2 ? (
            <>
              <HudPreferences />
              <Toggle name="Contextual hints" id="hints" />
              <Toggle name="Damage numbers" id="motionNumbers" />
              <Toggle name="Captions" id="captions" />
              <p>
                Safe zones move the HUD inward from each edge. Native uses the full screen width. Touch
                controls follow your device’s safe area.
              </p>
            </>
          ) : tab === 3 ? (
            <>
              <Toggle name="Mute game audio" id="mute" />
              <Range name="Master" id="master" />
              <Range name="Music" id="music" />
              <Range name="Sound effects" id="effects" />
              <Range name="Hero dialogue" id="dialogue" />
              <Range name="Party voice" id="voice" />
              <Toggle name="Push to talk" id="push" />
              <Toggle name="Captions" id="captions" />
              <p>
                Voice is off when you join a party. Enable your microphone from Party & friends.{' '}
                {p.push
                  ? 'Hold ' + key('pushVoice') + ' to speak while playing.'
                  : 'Your microphone stays open while voice is enabled.'}
              </p>
            </>
          ) : tab === 4 ? (
            <>
              <input
                type="search"
                aria-label="Find action"
                placeholder="Find an action…"
                value={filter}
                onInput={(e) => search(e.currentTarget.value)}
              />
              <p>
                Choose an action and press a key or mouse button. Conflicting bindings swap places. Escape
                cancels. Snap to grid and Mastery move can share a key. Numpad 1–4 can also switch heroes.
                Side buttons dodge and aim.
              </p>
              <div class="grid bindingList">
                {binds
                  .filter((k) => pretty(k).toLowerCase().includes(filter.toLowerCase()))
                  .map((k) => (
                    <Button aria-pressed={listening.value === k} onClick={() => (listening.value = k)}>
                      <span>{pretty(k)}</span>
                      <kbd>{listening.value === k ? 'Press key' : prettyKey(p.bindings[k])}</kbd>
                    </Button>
                  ))}
              </div>
            </>
          ) : (
            <>
              <Head>{gamepad.value || 'No controller connected'}</Head>
              <small>
                Navigate with the left stick or D-pad. Left and right adjust a slider or list. Use the bumpers
                to move between controls. Confirm with {buttons[0]} or go back with {buttons[1]}.
              </small>
              <label class="pref">
                Button layout
                <select value={p.layout} onChange={(e) => adjust({ layout: e.currentTarget.value })}>
                  {['Auto', 'Xbox', 'PlayStation'].map((s) => (
                    <option>{s}</option>
                  ))}
                </select>
              </label>
              <Range name="Stick dead zone" id="deadzone" from={0.02} to={0.4} step={0.01} factor={100} />
              <Range name="Vibration" id="rumble" />
              <small>
                Move with the left stick and look with the right. In placement, {buttons[4]}, {buttons[5]},
                D-pad down and left pick a defense. On the tactical map, use {buttons[2]} to build, the right
                stick to aim and {buttons[7]} to ping, draw or place. In the wheel, {buttons[7]} confirms and{' '}
                {buttons[3]} pauses. Press {buttons[8]} and {buttons[9]} together to pause during play.
              </small>
              <p>
                These assignments apply during play. Conflicting actions swap buttons. During a battle the
                Ready button performs your mastery move unless you give the move its own button.
              </p>
              <div class="grid">
                {buttons.map((name, i) => (
                  <label class="padBinding">
                    <b>{name}</b>
                    <select
                      aria-label={name}
                      data-mapbutton={i}
                      value={draft?.index === i ? draft.binding : p.pad[i]}
                      onChange={(e) => bindPad(i, e.currentTarget.value as Binding)}
                    >
                      {binds.map((k) => (
                        <option value={k}>{pretty(k)}</option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </>
          )}
        </div>
        <small class={draft ? 'padHint' : ''} role="status">
          {draft
            ? buttons[draft.index] +
              ' → ' +
              pretty(draft.binding) +
              ' · ' +
              buttons[0] +
              ' Save · ' +
              buttons[1] +
              ' Cancel'
            : padActive.value
              ? 'Use ' + buttons[0] + ' to confirm and ' + cancelKey() + ' to go back.'
              : 'Saved automatically on this device.'}
        </small>
      </Panel>
    </Shell>
  );
}
const tips = (touch: boolean) => [
  [
    'Protect the Heartstone',
    'Enemies enter at red gates. Track the dotted routes on your tactical map. Losing a Heartstone ends the defense. The first preparation has no time limit.',
  ],
  [
    'Build a kill zone',
    touch
      ? 'Tap the map, then Build. Pick a defense, tap the ground and choose Place. Try a bolt turret near the first bend. Build a wall with a damaging defense behind it to hold a lane.'
      : 'Open the tactical map before the wave and select Remote build. Pick a defense, point at the ground, then place it. Try a bolt turret near the first bend. Build a wall with a damaging defense behind it to hold a lane.',
  ],
  [
    'Stretch your budget',
    'Your party shares Defense Units (DU). Selling or losing a defense frees its DU for everyone. Spend your own mana to build, upgrade and repair. Manage your defenses remotely during preparation or within 10 m during combat.',
  ],
  [
    'Take the field',
    touch
      ? 'Tap Ready to start. Move with your left thumb. Hold Fire with your right thumb and drag to aim. Tap the weapon to switch. Hold the hand prompt near a fallen ally to revive them.'
      : 'Ready up to start. Click the world to aim. Weapons can fire continuously. Try alternate fire, dodge through attacks and switch weapons while you reload. Hold Interact near a fallen ally to revive them.',
  ],
  [
    'Coordinate a defense',
    (touch
      ? 'Tap the three dots and choose Ping, or draw a route on the map. '
      : 'Ping a lane with the middle mouse button, or draw a route on the map. ') +
      'Stand near a map control and interact to change the battlefield. The field guide and inventory leave the fight running.',
  ],
  [
    'Keep your loot',
    'Each player receives personal drops. Check your map to protect a high-risk item. During preparation you can extract from risky runs. Checkpoint rewards are safe. In campaign and boss hunts you keep collected loot.',
  ],
  [
    'Mix your deck',
    'Recruit up to four active heroes. Switch in preparation or every 30 seconds in combat. Each gets XP and recovers while off the field. A tower keeps the stats of the hero who built it.',
  ],
  [
    'Try a shorter defense',
    'Choose Indoor siege under Play. Scout the gates and try the switch before you fight. All four rooms open immediately. The regional boss arrives on wave four. Wins count toward indoor best times.',
  ],
  [
    'Grow your fortress',
    'In Headquarters, walk beneath the clock and through the Armory to the throne hall. Interact at the throne to plan an indoor siege. Take either staircase to the roof. Train with any enemy in the yard. Restore rooms to unlock discounts and space. Find gear in the world map’s Loot tab and search the Codex for its source.',
  ],
];
const touchGuide = [
  [ChevronsUp, 'Move and sprint', 'Drag the left stick farther to sprint. Swipe the world to look around.'],
  [Crosshair, 'Fire', 'Hold to attack. Drag as you fire to track a moving enemy.'],
  [Scan, 'Precision aim', 'Tap to zoom in. Tap again to return to the normal view.'],
  [LocateFixed, 'Target lock', 'Tap to follow a nearby enemy. Tap again to release.'],
  [Shield, 'Alternate attack', 'Try the secondary attack for your current weapon.'],
  [RotateCw, 'Reload and switch', 'Tap the circular arrow to reload. Tap the weapon name to switch.'],
  [ChevronUp, 'Jump', 'Tap again in the air to double jump.'],
  [ChevronsRight, 'Dodge', 'Move the stick toward safety and tap to evade.'],
  [ArrowDownToLine, 'Slide', 'Slide while moving to get beneath incoming attacks.'],
  [
    Hand,
    'Interact and revive',
    'Tap the prompt to talk, collect or use a control. Hold it to revive an ally.',
  ],
  [Radar, 'Map and construction', 'Before a wave, tap the map, Build, a defense and a spot, then Place.'],
  [CircleDot, 'Quick actions', 'Open the wheel to use your ultimate or command your companion.'],
  [Ellipsis, 'More actions', 'Chat, ping, switch heroes or open your party.'],
] as const;
function TouchGuide() {
  return (
    <Panel class="settingsNav quickGuide">
      <h2>Touch controls</h2>
      <div class="scroll stack grow">
        {touchGuide.map(([Icon, name, text]) => (
          <article class="tip">
            <b>
              <Icon />
            </b>
            <div>
              <h3>{name}</h3>
              <p>{text}</p>
            </div>
          </article>
        ))}
      </div>
      <Button onClick={back} accent="gold">
        Return
      </Button>
    </Panel>
  );
}
export function Help() {
  const [tab, set] = useState(0);
  const touch = touchUI.value;
  return (
    <Shell
      title="Field guide"
      class="dark systemScreen"
      panes={['Field notes', touch ? 'Touch controls' : 'Quick keys']}
    >
      <Panel class="grow">
        <Tabs
          tabs={['First defense', touch ? 'Keyboard' : 'Controls', 'Team play']}
          value={tab}
          onChange={set}
        />
        <div class="scroll stack" key={tab}>
          {tab === 1 ? (
            <div class="grid keyHelp">
              {binds.map((k) => (
                <div class="row between">
                  <span>{pretty(k)}</span>
                  <kbd>{key(k)}</kbd>
                </div>
              ))}
            </div>
          ) : (
            tips(touch)
              .slice(tab === 2 ? 4 : 0, tab === 2 ? undefined : 4)
              .map(([name, text], i) => (
                <article class="tip">
                  <b>{i + 1}</b>
                  <div>
                    <h3>{name}</h3>
                    <p>{text}</p>
                  </div>
                </article>
              ))
          )}
        </div>
        <div class="grow" />
        <div class="row end">
          {profile.value?.heroes.length && <Button onClick={() => go('codex')}>Open Codex</Button>}
          <Button onClick={back} accent="gold">
            Return
          </Button>
        </div>
      </Panel>
      {touch ? (
        <TouchGuide />
      ) : (
        <Panel class="settingsNav quickGuide">
          <h2>Quick keys</h2>
          <div class="scroll stack grow">
            {(
              [
                'fire',
                'alt',
                'technique',
                'aim',
                'use',
                'build',
                'map',
                'ready',
                'dodge',
                'ping',
                'inventory',
                'party',
                'help',
              ] as Binding[]
            ).map((k) => (
              <div class="row between">
                <span>{pretty(k)}</span>
                <kbd>{key(k)}</kbd>
              </div>
            ))}
          </div>
          <p>Press {cancelKey()} to close the top menu or release your pointer.</p>
          <Button onClick={() => go('settings')}>
            <Keyboard />
            Remap controls
          </Button>
        </Panel>
      )}
    </Shell>
  );
}
