import { reviewOrder, scouting } from '../play/fieldActions';
import { construction } from '../play/frontier';
import { useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import {
  Anchor,
  ArrowDownToLine,
  Backpack,
  Check,
  ChevronUp,
  ChevronsDown,
  ChevronsRight,
  ChevronsUp,
  CircleDot,
  Crosshair,
  Ellipsis,
  Footprints,
  Grid2X2,
  Hammer,
  Hand,
  LocateFixed,
  MapPin,
  Maximize,
  Menu,
  MessageSquare,
  Mic,
  Minimize,
  Pencil,
  Radar,
  RotateCw,
  Scan,
  Shield,
  Shuffle,
  Swords,
  Users,
  Wind,
  X,
  Zap,
} from 'lucide-preact';
import { compactPrompt } from '../play/prompts';
import { techniques, weapons } from '../../../packages/content';
import type { Mobility, Player, Snapshot } from '../../../packages/sim/types';
import { go, pocket } from '../store';
import { settings } from '../settings';
import {
  building,
  cancel,
  decor,
  drawing,
  heroKeys,
  interactOnce,
  interactPrompt,
  locked,
  selectTower,
  setBuild,
  snapGrid,
  toggleMap,
  touchAction,
} from '../play/controls';
import { resetTouch, touchAim } from '../play/touchControls';
import type { HoldAction } from '../play/touch';
import { canFullscreen, fullscreen, toggleFullscreen } from '../play/touchViewport';
import { voiceActive } from '../play/voice';
import { Art } from './common';
import { MoveTouch } from './techniques';

type ControlProps = {
  label: string;
  children: ComponentChildren;
  selected?: boolean;
  onTap?: () => void;
} & ({ hold: true; action: HoldAction | 'move' } | { hold?: false; action: string });

function Control(props: ControlProps) {
  return (
    <button
      type="button"
      class="touchButton"
      data-touch={props.action}
      data-touch-hold={props.hold || undefined}
      aria-label={props.label}
      aria-pressed={props.selected}
      title={props.label}
      onClick={(event) => {
        if (!props.hold) props.onTap?.();
        else if (!event.detail && props.action !== 'move' && props.action !== 'pushVoice') {
          // Keyboard and assistive activation can produce a click without
          // a pointer sequence. Give this one simulation tick like a tap.
          touchAction(props.action);
        }
      }}
    >
      {props.children}
    </button>
  );
}

function Tools({ p }: { p: Player }) {
  const [tools, show] = useState(false);
  return (
    <>
      <div class="touchBar" role="group" aria-label="Game controls">
        <Control action="pause" label="Menu" onTap={() => go('pause')}>
          <Menu />
        </Control>
        <Control action="wheel" label="Quick actions" onTap={() => touchAction('wheel')}>
          <CircleDot />
        </Control>
        <Control action="inventory" label="Inventory" onTap={() => go('inventory')}>
          <Backpack />
        </Control>
        <Control
          action="more"
          label="More actions"
          selected={tools}
          onTap={() => {
            resetTouch();
            show(!tools);
          }}
        >
          <Ellipsis />
        </Control>
      </div>
      {tools && (
        <div class="touchExtras" onClick={() => show(false)}>
          <div class="glass" role="group" aria-label="More actions">
            <Control action="chat" label="Chat" onTap={() => touchAction('chat')}>
              <MessageSquare />
              Chat
            </Control>
            <Control action="party" label="Party" onTap={() => go('party')}>
              <Users />
              Party
            </Control>
            <Control action="ping" label="Ping" onTap={() => touchAction('ping')}>
              <MapPin />
              Ping
            </Control>
            <Control action="shoulder" label="Swap shoulder" onTap={() => touchAction('shoulder')}>
              <Shuffle />
              Shoulder
            </Control>
            {canFullscreen.value && (
              <Control action="fullscreen" label="Fullscreen" onTap={() => void toggleFullscreen()}>
                {fullscreen.value ? <Minimize /> : <Maximize />}
                {fullscreen.value ? 'Exit full' : 'Full'}
              </Control>
            )}
            {p.deck.map((hero, index) => (
              <Control
                action={'hero' + index}
                label={'Switch to ' + hero.name}
                selected={p.active === index}
                onTap={() => touchAction(heroKeys[index])}
              >
                <Art sheet="heroes" n={hero.classId} />
                <span>{hero.name}</span>
              </Control>
            ))}
            <Control action="close-more" label="Close actions">
              <X />
              Close
            </Control>
          </div>
        </div>
      )}
    </>
  );
}

const traversal = {
  airDash: ['Air dash', <ChevronsUp />],
  wallRun: ['Wall run', <Footprints />],
  glide: ['Glide', <Wind />],
  grapple: ['Grapple', <Anchor />],
  slam: ['Heavy slam', <ChevronsDown />],
  teleport: ['Teleport', <Zap />],
} as const satisfies Record<Mobility, readonly [string, ComponentChildren]>;

function Movement() {
  const mobility = pocket.value?.mobility ?? [];
  return (
    <>
      <Control hold action="move" label="Move · drag farther to sprint">
        <ChevronsUp />
        <span class="touchKnob" />
      </Control>
      <div class="touchTravel">
        <Control hold action="slide" label="Slide">
          <ArrowDownToLine />
        </Control>
        {mobility.map((action) => (
          <Control key={action} hold action={action} label={traversal[action][0]}>
            {traversal[action][1]}
          </Control>
        ))}
        {voiceActive.value && settings.value.push && (
          <Control hold action="pushVoice" label="Hold to speak">
            <Mic />
          </Control>
        )}
      </div>
    </>
  );
}

function Combat({ p, finished, resting }: { p: Player; finished: boolean; resting?: boolean }) {
  const hero = p.deck[p.active];
  const gun = weapons[hero.weapons[hero.weapon]];
  return (
    <div class="touchCombat" role="group" aria-label={finished ? 'Traversal' : 'Combat'}>
      {!finished && (
        <>
          <Control hold action="fire" label="Fire · drag to aim">
            {gun.melee ? <Swords /> : <Crosshair />}
          </Control>
          <Control hold action="alt" label={'Alternate attack · ' + gun.alternate}>
            <Shield />
          </Control>
          {!!hero.techniques?.[hero.weapon] && (
            <Control
              hold
              action="technique"
              label={'Mastery move · ' + techniques[hero.weapons[hero.weapon]].name}
            >
              <MoveTouch p={p} />
            </Control>
          )}
          <Control
            action="aim"
            label="Precision aim"
            selected={touchAim.value}
            onTap={() => touchAction('aim')}
          >
            <Scan />
          </Control>
          <Control
            action="lock"
            label="Lock target"
            selected={locked.value != null}
            onTap={() => touchAction('lock')}
          >
            <LocateFixed />
          </Control>
        </>
      )}
      {resting && (
        <Control action="aim" label="Ready weapon" onTap={() => touchAction('aim')}>
          <Crosshair />
        </Control>
      )}
      <Control hold action="jump" label="Jump">
        <ChevronUp />
      </Control>
      <Control hold action="dodge" label="Dodge">
        <ChevronsRight />
      </Control>
    </div>
  );
}

function fieldTouchState() {
  const outdoors = pocket.value?.frontier;
  const confirming = scouting.value || !!reviewOrder.value;
  const resting = !!outdoors && !outdoors.combat && !outdoors.active && !touchAim.value;
  return { confirming, placing: !!construction.value, resting };
}
export function TouchControls({
  p,
  exploring,
  finished,
}: {
  p: Player;
  exploring: boolean;
  finished: boolean;
}) {
  const info = pocket.value;
  const alive = p.state === 'alive';
  const build = building.value;
  const { confirming, placing, resting } = fieldTouchState();
  if (confirming) return null;
  if (placing) return alive ? <Movement /> : null;
  return (
    <>
      <Tools p={p} />
      <button class="touchRadar" data-touch="map" aria-label="Tactical map" onClick={toggleMap}>
        {info?.frontier && <MapPin />}
        <span>{info?.drops.length ? 'Loot · ' + info.drops.length : 'Map'}</span>
      </button>
      {alive && <Movement />}
      {alive && exploring && (
        <Control action="build" label="Build" onTap={() => setBuild(true)}>
          <Hammer />
          Build
        </Control>
      )}
      {(alive || p.state === 'down') && !build && (
        <Combat p={p} finished={finished || resting} resting={resting} />
      )}
      {build && <Placement />}
      {/* Open a menu on click. Swapping the HUD on pointerdown can send the
          synthesized click to the mission proposal button underneath it. */}
      {alive && !build && <TouchInteract />}
      {exploring && settings.value.hints && !info?.promptKind && (
        <span class="touchHint">Drag to look · Push the stick farther to sprint</span>
      )}
    </>
  );
}
function TouchInteract() {
  const prompt = interactPrompt.value;
  if (!prompt || (prompt.promptKind === 'loot' && pocket.value?.pickupIds?.length)) return null;
  return prompt.promptKind === 'siege' ? (
    <Control action="use" label={prompt.prompt} onTap={interactOnce}>
      <Hand />
      {prompt.prompt}
    </Control>
  ) : (
    <Control hold action="use" label={compactPrompt(prompt)}>
      <Hand />
      {compactPrompt(prompt)}
    </Control>
  );
}

export function TouchReload() {
  return (
    <Control hold action="reload" label="Reload">
      <RotateCw />
    </Control>
  );
}

function Placement() {
  const selected = selectTower.value !== undefined;
  return (
    <div class="touchPlace" role="group" aria-label="Placement">
      {!selected && (
        <>
          <Control action="place" label="Place" onTap={() => touchAction('fire')}>
            <Check />
            Place
          </Control>
          <Control action="rotate" label="Rotate" onTap={() => touchAction('rotate')}>
            <RotateCw />
          </Control>
          <Control
            action="snap"
            label="Snap to grid"
            selected={snapGrid.value}
            onTap={() => touchAction('snap')}
          >
            <Grid2X2 />
          </Control>
        </>
      )}
      <Control action="cancel" label="Cancel placement" onTap={cancel}>
        <X />
      </Control>
    </div>
  );
}

export function TouchMap({ s }: { s: Snapshot }) {
  const [dock, open] = useState('');
  const b = building.value;
  const placing = b || !!decor.value;
  const hq = s.phase === 'fortress';
  const party = hq && !placing && !drawing.value ? 'Residents' : hq ? 'Party' : 'Party & loot';
  return (
    <>
      <div class="touchMapBar" data-dock={dock}>
        <Control
          action="back"
          label="Return to hero"
          onTap={() => {
            if (decor.value) decor.value = undefined;
            toggleMap();
          }}
        >
          <X />
          <span>Return</span>
        </Control>
        {!decor.value && (hq || s.phase === 'prep') && (s.activity ?? s.config.mode) !== 1 && (
          <Control
            action="remote"
            label="Remote build"
            selected={b}
            onTap={() => {
              open('');
              drawing.value = false;
              setBuild(!b);
            }}
          >
            <Hammer />
            <span>Build</span>
          </Control>
        )}
        {!placing && (
          <Control
            action="draw"
            label={drawing.value ? 'Stop drawing' : 'Draw route'}
            selected={drawing.value}
            onTap={() => {
              open('');
              drawing.value = !drawing.value;
            }}
          >
            <Pencil />
            <span>Draw</span>
          </Control>
        )}
        <Control
          action="map-info"
          label="Map info"
          selected={dock === 'info'}
          onTap={() => open(dock === 'info' ? '' : 'info')}
        >
          <Radar />
          <span>Intel</span>
        </Control>
        <Control
          action="party-info"
          label={party}
          selected={dock === 'party'}
          onTap={() => open(dock === 'party' ? '' : 'party')}
        >
          <Users />
          <span>{party}</span>
        </Control>
      </div>
      {dock && <button class="touchMapDismiss" aria-label="Close map panel" onClick={() => open('')} />}
      {placing && <Placement />}
      {!dock && !placing && settings.value.hints && (
        <span class="touchHint">
          {drawing.value ? 'Drag to mark a route' : hq ? 'Tap a portrait to visit' : 'Tap the map to ping'}
        </span>
      )}
    </>
  );
}
