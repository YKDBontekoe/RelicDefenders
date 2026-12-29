import { EnemyId, ModeId } from '../../../packages/content/ids';
import { useState } from 'preact/hooks';
import { allyStatus, lowHealth } from '../play/ally';
import { upgrades } from '../play/defensePlacement';
import {
  Castle,
  Check,
  ChevronRight,
  Clock,
  Crown,
  Zap,
  Diamond,
  Hammer,
  Heart,
  Map as MapIcon,
  Menu,
  Mic,
  MousePointer2,
  Settings,
  Skull,
  Swords,
  Users,
  X,
} from 'lucide-preact';
import {
  abilities,
  classes,
  defenses,
  enemies,
  battlefield,
  maps,
  modes,
  modifiers,
  pets,
  weapons,
  difficultyName,
} from '../../../packages/content';
import type { Snapshot, Player } from '../../../packages/sim/types';
import { improveCost } from '../../../packages/sim/build';
import {
  ask,
  back,
  captured,
  chatOpen,
  go,
  localPlayer,
  mapView,
  me,
  messages,
  party,
  pocket,
  snap,
  wheelOpen,
} from '../store';
import { key, padActive, padKey, settings } from '../settings';
import { greetPasserby, passerby } from '../play/street';
import {
  branch,
  building,
  cancel,
  capture,
  choices,
  decor,
  heroKeys,
  interactPrompt,
  locked,
  pickWheel,
  ready,
  reason,
  setBuild,
  slot,
  slotKeys,
  toggleMap,
  training,
  practicingUntil,
  trainingStart,
  upgradeId,
  wheelChoice,
} from '../play/controls';
import { speaking, voiceActive } from '../play/voice';
import { chat, leave, send, vote } from '../net';
import { Art, Bar, Button, IconButton, Panel, fmt, timer } from './common';
import { Insignia } from './insignia';
import { Tactical, AbilityTray, BuildCard, Supplies } from './tactical';
import { Conversation, VisitFade, MeetPrompt } from './residents';
import { openDirectory, visit } from '../play/visits';
import { Pickup } from './pickup';
import { touchUI } from '../play/touchViewport';
import { touchAim } from '../play/touchControls';
import { TouchControls, TouchReload } from './touch';
import './hud.css';
function Training({ s, p }: { s: Snapshot; p: Player }) {
  const [kind, pick] = useState<number>(EnemyId.TrainingDummy);
  const stats = s.reports[p.id],
    start = trainingStart.value;
  const amount = stats ? stats.damage + stats.defenseDamage - start.damage : 0;
  return (
    <Panel class="training" title="Training grounds">
      <div class="row between">
        <b>{fmt(amount)} damage</b>
        <b>{fmt((amount * 30) / Math.max(30, s.tick - start.time))} DPS</b>
      </div>
      <select value={kind} onChange={(e) => pick(+e.currentTarget.value)}>
        <option value={EnemyId.TrainingDummy}>Practice dummies</option>
        {enemies.map((e, i) => (
          <option value={i}>{e.name}</option>
        ))}
      </select>
      <Button
        onClick={() => {
          send({ type: 'train', kind });
          trainingStart.value = { time: s.tick, damage: (stats?.damage ?? 0) + (stats?.defenseDamage ?? 0) };
        }}
      >
        Reset targets
      </Button>
      <Button onClick={() => (training.value = false)}>Close panel</Button>
    </Panel>
  );
}
export function Proposal() {
  const v = party.value?.proposal;
  if (!v) return null;
  return (
    <div class="vote glass">
      <p>Travel together to {battlefield(v.choice.map, v.choice.mode)?.name ?? 'headquarters'}?</p>
      <b>
        {modes[v.choice.mode].name} · {difficultyName(v.choice.difficulty)} · {v.yes.length}/
        {party.value?.size}
      </b>
      <div class="row center">
        <Button onClick={() => vote(false)}>Decline</Button>
        <Button disabled={v.yes.includes(me().id)} accent="teal" onClick={() => vote(true)}>
          Accept
        </Button>
      </div>
    </div>
  );
}

type PlayerView = { s: Snapshot; p: Player };

function MissionStatus({ s, p }: PlayerView) {
  const prep = s.phase === 'prep',
    info = pocket.value,
    group = s.players.filter((m) => m.connected && m.state !== 'extracted');
  const gatheringRaid =
    s.config.mode === ModeId.Raid && s.wave === 1 && group.length < modes[ModeId.Raid].min;
  if (s.phase === 'fortress')
    return (
      <div class="wave glass">
        <h2>
          <Castle /> {party.value?.home?.name || 'Headquarters'}
        </h2>
      </div>
    );
  return (
    <>
      <div class="wave glass">
        <div class="waveTitle">
          <span class="waveNo">
            <Swords /> Wave {s.wave}
            {s.waves ? ' / ' + s.waves : ''}
          </span>
          <h2>{battlefield(s.map, s.config.mode).name}</h2>
          <span class={prep ? 'aqua' : 'honey'}>
            {prep ? (
              s.remaining < 0 ? (
                'Preparation'
              ) : (
                <>
                  <Clock /> {timer(s.remaining / 30)}
                </>
              )
            ) : (
              <>
                <Skull /> {s.toSpawn + s.enemies.length} left
              </>
            )}
          </span>
        </div>
        <div class="objectives">
          {s.objectives.map((o, i) => (
            <div class={'objective ' + (o.hit > 0 ? 'underAttack' : '')}>
              <Diamond />
              <Bar val={o.hp} max={o.maxHp} />
              <span>{s.objectives.length > 1 ? String.fromCharCode(65 + i) : 'Heartstone'}</span>
              <b>{fmt(o.hp)}</b>
            </div>
          ))}
        </div>
        {s.modifier != null && s.modifier >= 0 && <small>Wave modifier · {modifiers[s.modifier].name}</small>}
      </div>
      {s.bossIntro > 0 && (
        <Button class="skip" onClick={ready}>
          Skip entrance <kbd>{key('ready')}</kbd>
        </Button>
      )}
      {prep && (
        <div class="readyGroup">
          <button class="ready" onClick={ready} aria-pressed={p.ready}>
            {p.ready ? <Check /> : <Swords />}
            {p.ready ? 'Ready' : s.players.length === 1 && !gatheringRaid ? 'Start wave' : 'Ready up'}
            {s.players.length > 1 ? ' · ' + group.filter((m) => m.ready).length + '/' + group.length : ''}
            <kbd>{key('ready')}</kbd>
          </button>
          {gatheringRaid && (
            <button class="raidInvite" onClick={() => go('party')}>
              <Users /> {group.length} / {modes[ModeId.Raid].min} needed · Invite players
            </button>
          )}
          {!!s.routeOptions?.length && (
            <div class="glass stack tight">
              <div class="kicker">Vote on the next region</div>
              {s.routeOptions.map((id, i) => (
                <Button aria-pressed={info?.route === !!i} onClick={() => send({ type: 'route', risk: !!i })}>
                  {i ? 'Risky' : 'Safe'} · {maps[id].name} · {s.routeVotes?.[i]}
                </Button>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
}
function Ally({ player, prep }: { player: Player; prep: boolean }) {
  const hero = player.deck[player.active],
    status = allyStatus(player),
    down = player.connected && player.state === 'down',
    urgent = down || (!status && lowHealth(hero));
  return (
    <div class={'ally glass' + (urgent ? ' urgent' : '')}>
      <Art sheet="heroes" n={hero.classId} />
      <div class="grow">
        <div class="allyName">
          {speaking.value.includes(player.id) && <Mic />}
          <b class="truncate">{player.name}</b>
          {prep && !status && player.ready && <Check aria-label="Ready" />}
          <span class="heroLevel">Lv. {hero.level}</span>
        </div>
        <div class="allyHealth">
          {down && <Bar val={player.revive} max={120} color="gold" />}
          {status ? (
            <span>{status}</span>
          ) : (
            <>
              <Bar val={hero.hp} max={hero.maxHp} color={urgent ? 'hp' : ''} />
              <Heart aria-label="Health" />
              <span>
                {fmt(hero.hp)} <small>/ {fmt(hero.maxHp)}</small>
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
function TopHud({ s, p }: PlayerView) {
  const hq = s.phase === 'fortress',
    prep = s.phase === 'prep';
  const bosses = s.enemies.filter((e) => e.boss >= 0);
  const loose = pocket.value?.drops.length ?? 0;
  return (
    <>
      <div class="quick glass">
        <IconButton title="Menu" onClick={() => go('pause')}>
          <Menu />
        </IconButton>
        <IconButton title="Party" onClick={() => go('party')}>
          <Users />
        </IconButton>
        <IconButton title="Tactical map" onClick={toggleMap}>
          <MapIcon />
        </IconButton>
        {loose > 0 && (
          <button
            type="button"
            class="icon lootCount"
            aria-label="Find uncollected loot"
            title={loose + (loose === 1 ? ' item' : ' items') + ' on the ground · Track on map'}
            onClick={toggleMap}
          >
            <Diamond size={15} />
            {loose}
          </button>
        )}
        {hq && (
          <IconButton title="Headquarters" onClick={() => openDirectory()}>
            <Castle />
          </IconButton>
        )}
        {voiceActive.value && <Mic class="aqua" />}
      </div>
      <div class="statusTop">
        <MissionStatus s={s} p={p} />
        {bosses.length > 0 && (
          <div class="bossMeters">
            {bosses.map((e) => (
              <div class="glass" key={e.id}>
                <div class="row between">
                  <b>
                    <Crown /> {maps[e.boss].boss}
                  </b>
                  <span>{Math.ceil((100 * e.hp) / e.maxHp)}%</span>
                </div>
                <Bar val={e.hp} max={e.maxHp} color="hp" />
                {e.part > 0 && <Bar val={e.part} max={e.maxPart} color="gold" />}
                <small>{maps[e.boss].counter}</small>
              </div>
            ))}
          </div>
        )}
      </div>
      <div class="statusLeft">
        {s.players.map((m) => (m.id === p.id ? null : <Ally key={m.id} player={m} prep={prep} />))}
        {prep && !building.value && settings.value.hints && (
          <div class="context glass">
            <div class="row between">
              <div class="kicker">Incoming</div>
              <strong>
                <Skull /> {s.toSpawn}
              </strong>
            </div>
            <small>
              {s.forecast
                .map((n, i) => (n ? enemies[i].name + '\u00a0×' + n : ''))
                .filter(Boolean)
                .join(' · ')}
            </small>
            {!!s.bossCount && (
              <b class="incomingBoss">
                <Crown /> {s.bossCount === 1 ? 'Boss incoming' : s.bossCount + ' bosses incoming'}
              </b>
            )}
            <hr />
            <p>{battlefield(s.map, s.config.mode)?.mechanic}</p>
          </div>
        )}
        {hq && (
          <Button class="services" onClick={() => openDirectory()}>
            Residents & rooms
            <ChevronRight />
          </Button>
        )}
        {p.buffs.map((v) => (
          <small class="glass">{v}</small>
        ))}
      </div>
    </>
  );
}
function Courtyard({ s, p }: PlayerView) {
  const host = party.value?.home?.name;
  const nearby = passerby(s);
  const other = s.players.filter((m) => p.id !== m.id);
  return (
    <>
      <div class="residence">
        <div class="kicker">
          <Castle />
          {host}
        </div>
        <h1>Headquarters</h1>
        <button class="roomLink" aria-label="Residents & rooms" onClick={() => openDirectory()}>
          Residents & rooms <ChevronRight />
        </button>
        {other.length > 0 && (
          <div class="guests">
            {other.map((m) => (
              <button class="row" onClick={() => go('party')}>
                <Art sheet="heroes" n={m.deck[m.active].classId} />
                <span class="truncate">{m.name}</span>
                {speaking.value.includes(m.id) && <Mic />}
                {!m.connected && <small>Away</small>}
              </button>
            ))}
          </div>
        )}
      </div>
      <div class="courtyardControls">
        <button aria-label="Menu" onClick={() => go('pause')}>
          <kbd>{padActive.value ? key('wheel') : 'Esc'}</kbd> Menu
        </button>
        <button aria-label="Party" onClick={() => go('party')}>
          {!padActive.value && <kbd>{key('party')}</kbd>} Party {voiceActive.value && <Mic class="aqua" />}
        </button>
        <button aria-label="Tactical map" onClick={toggleMap}>
          <kbd>{key('map')}</kbd> Map
        </button>
        <button aria-label="Build" onClick={() => setBuild(true)}>
          <kbd>{key('build')}</kbd> Build
        </button>
      </div>
      {nearby &&
        !pocket.value?.prompt &&
        (nearby.speaking ? (
          <div class="interact streetReply" role="status">
            <b>{nearby.visitor.name}</b> {nearby.visitor.line}
          </div>
        ) : (
          <button
            class="interact meet streetPrompt"
            data-touch={touchUI.value ? 'use' : undefined}
            onClick={() => greetPasserby(s)}
            aria-label={'Greet ' + nearby.visitor.name}
          >
            <kbd>{key('use')}</kbd>
            <span>Greet {nearby.visitor.name}</span>
          </button>
        ))}
      {settings.value.hints && !captured.value && !padActive.value && !pocket.value?.prompt && !nearby && (
        <button class="lookHint" onClick={() => void capture()}>
          <MousePointer2 />
          Click to look around
        </button>
      )}
    </>
  );
}
function HeroHud({ p }: { p: Player }) {
  const h = p.deck[p.active],
    cls = classes[h.classId];
  return (
    <div class="heroHud">
      <div class="deckMini row">
        {p.deck.map((hero, i) => (
          <button
            title={hero.name}
            onClick={() => send({ type: 'switch', slot: i })}
            aria-pressed={p.active === i}
          >
            <Art sheet="heroes" n={hero.classId} />
            <kbd>{key(heroKeys[i])}</kbd>
          </button>
        ))}
        {p.swap > 0 && <small>{timer(p.swap / 30)}</small>}
      </div>
      <div class="heroBar glass" key={h.id}>
        <div class="row between">
          <h3>{h.name}</h3>
          <span class="heroLevel">Lv. {h.level}</span>
          <span class="grow" />
          <b class="dodges" title="Dodges">
            {[0, 1].map((i) => (
              <Diamond fill={p.dodges > i ? 'currentColor' : 'none'} />
            ))}
          </b>
        </div>
        <div class={lowHealth(h) ? 'vital urgent' : 'vital'}>
          <Heart />
          <Bar val={h.hp} max={h.maxHp} color="hp" />
          <span>
            {fmt(h.hp)} <small>/ {fmt(h.maxHp)}</small>
          </span>
        </div>
        <div class="vital power" title={cls.resource}>
          <Zap />
          <Bar val={h.resource} />
          <span>
            {Math.floor(h.resource)} <small>{cls.resource}</small>
          </span>
        </div>
      </div>
    </div>
  );
}
function EquipmentHud({ s, p }: PlayerView) {
  const h = p.deck[p.active],
    weapon = h.weapons[h.weapon],
    gun = weapons[weapon],
    ammo = h.ammo[h.weapon],
    capacity = h.capacity[h.weapon],
    low = !!capacity && ammo <= Math.ceil(capacity / 5),
    weaponsOnly = (s.activity ?? s.config.mode) === 1;
  const b = building.value,
    free = !captured.value && !padActive.value && p.state === 'alive';
  return (
    <>
      <HeroHud p={p} />
      <div class="abilitiesWrap">
        <div class="keytip row center">
          {free && (
            <button class="capture" onClick={() => void capture()}>
              <MousePointer2 />
              Click to aim
            </button>
          )}
          {settings.value.hints && (
            <>
              <button onClick={toggleMap}>
                <kbd>{key('map')}</kbd>Tactical map
              </button>
              {!free && (
                <span>
                  <kbd>{key('wheel')}</kbd> Menu
                </span>
              )}
            </>
          )}
        </div>
        {weaponsOnly ? (
          <div class="glass survivalHint">Survival · Weapons only</div>
        ) : (
          <AbilityTray player={p} />
        )}
      </div>
      <div class="weaponHud glass">
        {!weaponsOnly && <Supplies s={s} p={p} />}
        <button
          class={'gun' + (low ? ' low' : '')}
          aria-label={touchUI.value ? 'Switch weapon · ' + gun.name : undefined}
          title={gun.alternate}
          disabled={b}
          onClick={() => slot(h.weapon ? 0 : 1)}
        >
          <Art sheet="equipment" n={gun.icon} />
          <div class="grow">
            <h3>{gun.name}</h3>
            <small>
              {h.reload ? (
                'Reloading'
              ) : low ? (
                <>
                  <kbd>{key('reload')}</kbd> Reload
                </>
              ) : (
                <>
                  {gun.alternate} · {key('alt')}
                </>
              )}
            </small>
          </div>
          <b class={low && !h.reload ? 'warn' : ''}>
            {h.reload ? (Math.ceil(h.reload / 3) / 10).toFixed(1) + 's' : capacity ? ammo : '∞'}
          </b>
          {!!capacity && !h.reload && (
            <span class="magazine" title="Magazine capacity">
              / {capacity}
            </span>
          )}
        </button>
        {touchUI.value && !b && !!capacity && <TouchReload />}
      </div>
    </>
  );
}
function CommandWheel({ player, match }: { player: Player; match: Snapshot }) {
  const hero = player.deck[player.active],
    next = player.deck[(player.active + 1) % player.deck.length],
    selected = wheelChoice.value;
  const readyLabel = match.bossIntro
    ? 'Skip introduction'
    : match.phase !== 'prep'
      ? 'During preparation'
      : player.ready
        ? 'Withdraw readiness'
        : 'Prepare for the wave';
  const details = [
    readyLabel,
    'Choose a defense',
    'Plan your route',
    player.deck.length > 1 ? 'Switch to ' + next.name : 'One hero in deck',
    abilities[hero.ultimate].name,
    pets[hero.pet]?.name ?? 'No companion equipped',
    'Manage your group',
    'Game preferences',
  ];
  const marks = [
    <Check />,
    <Hammer />,
    <MapIcon />,
    <Insignia name="roster" />,
    <Art sheet="abilities" n={hero.ultimate} />,
    hero.pet < 0 ? <Insignia name="pets" /> : <Art sheet="pets" n={hero.pet} />,
    <Users />,
    <Settings />,
  ];
  return (
    <div class="scrim">
      <div class="wheel" role="group" aria-label="Quick actions">
        <div class="wheelCaption" aria-hidden="true">
          <strong>{choices[selected]}</strong>
          <span>{details[selected]}</span>
        </div>
        {choices.map((name, i) => (
          <button
            class="wheelAction"
            aria-pressed={i === selected}
            onClick={() => pickWheel(i)}
            style={{
              left: 50 + Math.sin((i * Math.PI) / 4) * 44 + '%',
              top: 50 - Math.cos((i * Math.PI) / 4) * 44 + '%',
            }}
          >
            <span class="wheelMark" aria-hidden="true">
              {marks[i]}
            </span>
            {name}
          </button>
        ))}
        {padActive.value && (
          <span class="padPause">
            <kbd>{padKey(3)}</kbd> Pause
          </span>
        )}
        <IconButton title="Cancel" onClick={cancel}>
          <X />
        </IconButton>
      </div>
    </div>
  );
}
export function Hud() {
  const s = snap.value,
    p = localPlayer(s);
  if (!s || !p) return null;
  const hq = s.phase === 'fortress',
    b = building.value,
    map = mapView.value;
  const exploring =
    hq &&
    !map &&
    !b &&
    !decor.value &&
    !training.value &&
    !touchAim.value &&
    locked.value == null &&
    p.state === 'alive' &&
    practicingUntil.value < s.tick;
  const opts = settings.value,
    target = s.towers.find((t) => t.id === upgradeId.value);
  const miniLeft = opts.minimapLeft && !map,
    alive = p.state === 'alive',
    prompt = interactPrompt.value,
    info = pocket.value;
  const boss = s.enemies.find((e) => e.boss >= 0);
  if (
    !map &&
    !b &&
    !chatOpen.value &&
    alive &&
    boss &&
    s.bossIntro > 0 &&
    !opts.fixed &&
    !opts.reducedMotion
  ) {
    const enemy = maps[boss.boss];
    return (
      <div class="entrance" role="region" aria-label="Boss entrance">
        <div class="opponent">
          <h1>{enemy.boss}</h1>
          <span>{enemy.counter}</span>
        </div>
        <button onClick={ready}>
          <kbd>{key('ready')}</kbd> Skip entrance
        </button>
      </div>
    );
  }
  if (visit.value) return <VisitFade />;
  if (hq && info?.talkingTo != null) return <Conversation key={info.talkingTo} index={info.talkingTo} />;
  return (
    <div
      class={
        'hud ' +
        (map ? 'tactical ' : '') +
        (exploring ? 'exploring ' : '') +
        (b ? 'placement ' : '') +
        (miniLeft ? 'flip' : '')
      }
      style={{ maxWidth: touchUI.value ? undefined : opts.safeWidth + 'px' }}
    >
      {map ? (
        <Tactical s={s} p={p}>
          <MissionStatus s={s} p={p} />
        </Tactical>
      ) : exploring ? (
        <Courtyard s={s} p={p} />
      ) : (
        <>
          <TopHud s={s} p={p} />
          {hq && training.value && <Training s={s} p={p} />}
          {s.notice &&
            !s.enemies.some(
              (e) => e.boss >= 0 && s.notice === maps[e.boss].boss + ' · ' + maps[e.boss].counter,
            ) && (
              <div class="notice glass" key={s.notice} role="status">
                {s.notice}
              </div>
            )}
          {(b || decor.value) && <BuildCard s={s} p={p} />}
          <EquipmentHud s={s} p={p} />
        </>
      )}
      {!map &&
        (!alive ? (
          <div class="downed glass">
            <h2>{p.state === 'down' ? 'Downed' : p.state === 'dead' ? 'Spectating' : 'Extracted'}</h2>
            <p>
              {p.state === 'down'
                ? 'Get a kill or have an ally revive you.'
                : p.state === 'dead'
                  ? p.timer < 0
                    ? 'No respawn until next wave.'
                    : 'Returning in ' + timer(p.timer / 30)
                  : 'Your rewards are safe.'}
            </p>
            {p.state === 'down' && (
              <>
                <b>{timer(p.timer / 30)}</b>
                <Bar val={p.revive} max={120} />
              </>
            )}
            {p.state === 'extracted' && (
              <Button accent="gold" onClick={() => void leave()}>
                Return to camp
              </Button>
            )}
          </div>
        ) : b || decor.value || exploring ? (
          <div class={'cross ' + (b || decor.value ? (reason.value ? 'bad' : 'good') : '')}>
            <i />
            <i />
            <i />
            <i />
            <b />
          </div>
        ) : null)}
      {!map && alive && !b && !decor.value && info && info.drops.length > 0 && (
        <Pickup p={p} info={info} difficulty={s.config.difficulty} />
      )}
      {touchUI.value && !map && <TouchControls p={p} exploring={exploring} />}
      {!touchUI.value && !map && prompt && (prompt !== 'Collect loot' || b || !info?.drops.length) && (
        <MeetPrompt prompt={prompt} />
      )}
      {touchUI.value && chatOpen.value && (
        <button class="touchChatDismiss" aria-label="Close chat" onClick={cancel} />
      )}
      {chatOpen.value ? (
        <form
          class="chatbox glass"
          onSubmit={(e) => {
            e.preventDefault();
            chat((e.currentTarget.elements.namedItem('text') as HTMLInputElement).value);
            chatOpen.value = false;
          }}
        >
          {messages.value.slice(-7).map((m) => (
            <p>
              <b class="aqua">{m.name}</b> {m.text}
            </p>
          ))}
          <input
            name="text"
            maxLength={230}
            placeholder="Party chat"
            ref={(el) => {
              if (el) el.focus();
            }}
          />
          <Button type="submit">Send</Button>
          {touchUI.value && <Button onClick={cancel}>Cancel</Button>}
        </form>
      ) : null}
      {target && (
        <div class="scrim">
          <Panel class="modal" title={'Level ' + (target.tier + 1) + ' · ' + defenses[target.kind].name}>
            <p>Choose an evolution. Spend {improveCost(target)} mana.</p>
            {upgrades(target).map((name, i) => (
              <Button onClick={() => branch(i)}>
                <kbd>{key(slotKeys[i])}</kbd>
                {name}
              </Button>
            ))}
            <Button onClick={cancel}>Cancel</Button>
          </Panel>
        </div>
      )}
      {wheelOpen.value && <CommandWheel player={p} match={s} />}
    </div>
  );
}
export function Pause() {
  const s = snap.value;
  return (
    <main class="scrim pause">
      <Panel
        class="pausePanel"
        title={(s && battlefield(s.map, s.config.mode)?.name) ?? 'Headquarters'}
        kicker="Online · simulation continues"
      >
        <div class="scroll stack">
          <Button
            accent="gold"
            class="cta"
            onClick={() => {
              back();
              void capture();
            }}
          >
            Resume
          </Button>
          <Button onClick={() => go('party')}>
            <Users />
            Party & friends
          </Button>
          {s?.phase === 'fortress' && <Button onClick={() => openDirectory()}>Residents & rooms</Button>}
          <div class="grid">
            <Button onClick={() => go('inventory')}>Inventory</Button>
            <Button onClick={() => go('skills')}>Skills</Button>
            <Button onClick={() => go('help')}>Field guide</Button>
            <Button onClick={() => go('settings')}>Settings</Button>
          </div>
          {s?.phase === 'prep' && s.wave === 1 && <Button onClick={() => go('world')}>Change mission</Button>}
          <Button
            onClick={() => {
              if (s?.phase === 'fortress') void leave();
              else
                ask(
                  'Leave the mission?',
                  'Keep committed loot. Any unprotected rewards at risk will be lost. You cannot rejoin after leaving.',
                  'Leave party',
                  () => void leave(),
                );
            }}
          >
            Return to camp
          </Button>
        </div>
      </Panel>
    </main>
  );
}
