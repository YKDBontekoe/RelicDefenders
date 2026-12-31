import { DecorationId } from '../../../packages/content/props';
import { useState } from 'preact/hooks';
import {
  BookOpen,
  ChevronRight,
  Copy,
  Compass,
  Crosshair,
  Flame,
  DoorOpen,
  Gem,
  Hammer,
  Move,
  PawPrint,
  Shield,
  ShoppingBag,
  Trash2,
  Trophy,
  Users,
  Vault,
  Wrench,
} from 'lucide-preact';
import { FacilityId, facilities, maps, weapons, npcs, residentRoomName } from '../../../packages/content';
import {
  canPay,
  economy,
  decorationLimit,
  decorations,
  formatCost,
  lighting,
  roomBenefits,
  rooms,
  themes,
  weather,
} from '../../../packages/progression';
import { act, ask, copy, escapeToPlay, go, link, me, party, working } from '../store';
import { placeDecoration } from '../play/controls';
import { approachResident, directoryRoom, residentDirectory } from '../play/visits';
import { key, padActive, padKey } from '../settings';
import { Art, Bar, Button, CostLine, Head, IconButton, Panel, Rule, Shell, Tabs, useScene } from './common';
import { roomUpgrade } from './roomUpgrade';
import './fortress.css';
const icons: Record<number, typeof Users> = {
  [FacilityId.GreatHall]: Users,
  [FacilityId.Blacksmith]: Hammer,
  [FacilityId.ArcaneLibrary]: BookOpen,
  [FacilityId.RuneLaboratory]: Gem,
  [FacilityId.TrainingGrounds]: Crosshair,
  [FacilityId.PetSanctuary]: PawPrint,
  [FacilityId.TrophyHall]: Trophy,
  [FacilityId.Armory]: Shield,
  [FacilityId.PortalChamber]: DoorOpen,
  [FacilityId.Marketplace]: ShoppingBag,
  [FacilityId.Vault]: Vault,
  [FacilityId.DefenseWorkshop]: Wrench,
  [FacilityId.CursedMerchant]: Flame,
  [FacilityId.Outskirts]: Compass,
} satisfies Record<(typeof FacilityId)[keyof typeof FacilityId], typeof Users>;
const roomCap = economy.forge.roomCap;
const styles = ['Amber', 'Azure', 'Jade', 'Amethyst'];
const tracks = ['Hearthside', ...maps.map((m) => m.name)];
function Personalize() {
  const p = me();
  const field = (id: 'theme' | 'light' | 'weather' | 'music', name: string, values: string[]) => (
    <label class="stack tight">
      <span>{name}</span>
      <select
        value={p.home[id]}
        disabled={working.value}
        onChange={(e) => void act({ type: 'home', [id]: +e.currentTarget.value })}
      >
        {values.map((label, i) => (
          <option value={i}>{label}</option>
        ))}
      </select>
    </label>
  );
  return (
    <div class="scroll stack grow">
      {field('theme', 'Architecture', themes)}
      {field('light', 'Time of day', lighting)}
      {field('weather', 'Weather', weather)}
      {field('music', 'Music', tracks)}
      <p>
        Changes are saved immediately. Everyone in this fortress shares its weather, lighting and soundtrack.
      </p>
      <Rule />
      <div class="row between">
        <span>Roaming companions</span>
        <b>{party.value?.home?.pets.length}</b>
      </div>
      <div class="row between">
        <span>Heroes on display</span>
        <b>{party.value?.home?.display.length}</b>
      </div>
      <div class="row between">
        <span>Hidden rooms found</span>
        <b>{p.home.secrets.length}</b>
      </div>
    </div>
  );
}
function Decorate() {
  const p = me(),
    [kind, choose] = useState(0),
    [variant, setVariant] = useState(0);
  const options =
    kind === DecorationId.Trophy
      ? maps.map((m) => m.boss)
      : kind === DecorationId.WeaponStand
        ? weapons.map((w) => w.name)
        : styles;
  const permitted = (n: number) =>
    kind === DecorationId.Trophy
      ? p.discovered.includes('Bosses-' + n)
      : kind === DecorationId.WeaponStand
        ? p.discovered.includes('Weapons-' + n)
        : kind !== DecorationId.RuneCircle || p.achievements.includes('collection-50');
  const available = p.home.decor.length < decorationLimit(p);
  const locked =
    kind === DecorationId.Trophy
      ? 'Defeat this boss to display a trophy.'
      : kind === DecorationId.WeaponStand
        ? 'Collect this weapon first.'
        : 'Complete half the Codex to unlock this decoration.';
  useScene({ mode: 'inspect', kind: 'decor', id: kind, variant });
  return (
    <div class="scroll stack grow">
      <div class="row between">
        <h3>Decorations</h3>
        <span>
          {p.home.decor.length} / {decorationLimit(p)}
        </span>
      </div>
      <div class="grid">
        {decorations.map((name, i) => (
          <Button
            aria-pressed={kind === i}
            onClick={() => {
              choose(i);
              setVariant(0);
            }}
          >
            {name}
          </Button>
        ))}
      </div>
      <label class="stack tight">
        {kind === DecorationId.Trophy ? 'Trophy' : kind === DecorationId.WeaponStand ? 'Weapon' : 'Color'}
        <select value={variant} onChange={(e) => setVariant(+e.currentTarget.value)}>
          {options.map((name, i) => (
            <option value={i}>
              {name}
              {!permitted(i) ? ' · Locked' : ''}
            </option>
          ))}
        </select>
      </label>
      {!permitted(variant) && <small class="warn">{locked}</small>}
      {!available && <small>Restore the Great Hall or Trophy Hall for more space.</small>}
      <Button
        accent="teal"
        disabled={working.value || !permitted(variant) || !available}
        onClick={() => placeDecoration(kind, variant)}
      >
        Place {decorations[kind]}
      </Button>
      <p>
        {padActive.value ? (
          <>
            Aim at a floor with the right stick. Press <kbd>{padKey(6)}</kbd> to rotate and{' '}
            <kbd>{padKey(7)}</kbd> to place.
          </>
        ) : (
          <>
            Point to a floor on the map. Rotate with the mouse wheel and press <kbd>{key('fire')}</kbd> to
            place.
          </>
        )}
      </p>
      {!!p.home.decor.length && <Head>Placed objects</Head>}
      {p.home.decor.map((d) => (
        <div class="row" key={d.id}>
          <div class="grow">
            <b>{decorations[d.kind]}</b>
            <small>
              {d.kind === DecorationId.Trophy
                ? maps[d.variant].boss
                : d.kind === DecorationId.WeaponStand
                  ? weapons[d.variant].name
                  : styles[d.variant]}{' '}
              · {d.x.toFixed(1)}, {d.z.toFixed(1)}
            </small>
          </div>
          <IconButton
            title={'Move ' + decorations[d.kind]}
            onClick={() => placeDecoration(d.kind, d.variant, d.id)}
          >
            <Move />
          </IconButton>
          <IconButton
            title={'Remove ' + decorations[d.kind]}
            onClick={() =>
              ask(
                'Remove decoration?',
                'You can place it again for free.',
                'Remove',
                () => void act({ type: 'remove', id: d.id }),
              )
            }
          >
            <Trash2 />
          </IconButton>
        </div>
      ))}
    </div>
  );
}
function RoomDetails({ room, levels, own }: { room: number; levels: number[]; own: boolean }) {
  const p = me();
  if (room === FacilityId.Outskirts)
    return (
      <p>
        Find Rowan beside Vaelor in the Portal Chamber. Take your Eternal heroes to Greenvale to explore,
        build a castle and defend it with friends.
      </p>
    );
  if (room === FacilityId.CursedMerchant)
    return (
      <p>
        Look beyond the left stairs in the castle. Vesper sells sealed gear for gold and buys back unprotected
        items from your bag.
      </p>
    );
  const { level, before, after, cost } = roomUpgrade(p, room, levels);
  return (
    <>
      <Head
        extra={
          <span>
            Level {level} / {roomCap}
          </span>
        }
      >
        {roomBenefits[room]}
      </Head>
      <Bar val={level} max={roomCap} color="gold" />
      <div class="roomUpgrade">
        <div>
          <small>{own ? 'Current' : 'Host’s room'}</small>
          <b>{before}</b>
        </div>
        {own && after && (
          <>
            <ChevronRight aria-hidden="true" />
            <div>
              <small>Level {level + 1}</small>
              <b class="leaf">{after}</b>
            </div>
          </>
        )}
      </div>
      {!own ? (
        <p>
          Only the host can restore rooms and decorate. You can use every service with your own heroes and
          gear.
        </p>
      ) : cost ? (
        <>
          <CostLine cost={cost} />
          <Button
            disabled={working.value || !canPay(p, cost)}
            onClick={() =>
              ask(
                'Restore ' + rooms[room] + '?',
                roomBenefits[room] + ' · ' + before + ' → ' + after + '.\n\nSpend ' + formatCost(cost) + '.',
                'Restore',
                () => void act({ type: 'room', room }, 'Room restored'),
              )
            }
          >
            <Hammer />
            Restore room
          </Button>
        </>
      ) : (
        <b class="leaf">Fully restored</b>
      )}
    </>
  );
}
export function Fortress() {
  const [tab, set] = useState(0),
    [room, choose] = useState(directoryRoom.peek());
  const p = me(),
    g = party.value,
    own = p.id === g?.leader;
  const levels = own ? p.home.rooms : (g?.home?.home.rooms ?? p.home.rooms);
  const Icon = icons[room];
  return (
    <Shell
      title="Headquarters"
      gallery
      panes={['Residents', 'Room']}
      class={'fortressView ' + (tab === 2 ? 'exhibitDecor' : '')}
      tools={
        <Button accent="bare" onClick={() => void copy(link())}>
          <Copy />
          Invite link
        </Button>
      }
    >
      <Panel
        class="rail directory"
        title={g?.home?.name ?? p.name}
        kicker={own ? 'Your headquarters' : 'Visiting headquarters'}
      >
        <div class="scroll stack grow roomsList">
          {residentDirectory.map((i) => {
            return (
              <button
                class="listrow"
                data-open-pane="1"
                aria-pressed={room === i}
                onClick={() => {
                  choose(i);
                  set(0);
                }}
              >
                <Art sheet="residents" n={i} />
                <div class="grow">
                  <h3>{npcs[i].name}</h3>
                  <small>{residentRoomName(i)}</small>
                </div>
                <span class="honey">
                  {i === FacilityId.Outskirts ? (
                    <Compass />
                  ) : i === FacilityId.CursedMerchant ? (
                    <Flame />
                  ) : (
                    <>
                      {'◆'.repeat(levels[i])}
                      {'◇'.repeat(roomCap - levels[i])}
                    </>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </Panel>
      <div class="centerTrack">
        <Button onClick={escapeToPlay}>Explore fortress</Button>
      </div>
      <Panel class="wide">
        <Tabs
          tabs={
            own
              ? [
                  room === FacilityId.Outskirts
                    ? 'Travel'
                    : room === FacilityId.CursedMerchant
                      ? 'Merchant'
                      : 'Restore',
                  'Atmosphere',
                  'Decorate',
                ]
              : ['Services']
          }
          value={tab}
          onChange={set}
        />
        {tab === 0 ? (
          <div class="scroll stack grow">
            <div class="roomTitle">
              <Art sheet="residents" n={room} />
              <div class="kicker">
                <Icon /> {residentRoomName(room)}
              </div>
              <h2>{npcs[room].name}</h2>
              <p>{facilities[room].description}</p>
            </div>
            <Button class="cta" accent="gold" onClick={() => approachResident(room)}>
              Visit {npcs[room].name}
              <ChevronRight />
            </Button>
            <Rule />
            <RoomDetails room={room} levels={levels} own={own} />
            <Head>Fortress restoration</Head>
            <Bar val={levels.reduce((a, b) => a + b, 0)} max={levels.length * roomCap} />
            <small>
              {levels.reduce((a, b) => a + b, 0)} of {levels.length * roomCap} improvements
            </small>
            <Button onClick={() => go('roster')}>Manage hero displays</Button>
            <small>
              Heroes outside your deck appear in the fortress. Unassigned companions roam the grounds.
            </small>
          </div>
        ) : tab === 1 ? (
          <Personalize />
        ) : (
          <Decorate />
        )}
      </Panel>
    </Shell>
  );
}
