import { CoreStatus } from './core';
import { Emblem } from './boonArt';
import { JourneyControls } from './journey';
import { PrestigeMark } from '../insignia';
import { Reconnecting } from '../reconnecting';
import type { Snapshot, Player } from '../../../../packages/sim/types';
import { pocket, party, go } from '../../store';
import { ModeId } from '../../../../packages/content/ids';
import { hordeWave } from '../../../../packages/content/assault';
import { modes, battlefield, daily, modifiers, maps, enemyById } from '../../../../packages/content';
import {
  Castle,
  Swords,
  Clock,
  Skull,
  Diamond,
  Check,
  Users,
  Mic,
  Heart,
  Menu,
  Map as MapIcon,
  Crown,
  ChevronRight,
} from 'lucide-preact';
import { timer, Bar, fmt, Button, Art, IconButton } from '../common';
import { ready, openDraft, toggleMap, building } from '../../play/controls';
import { key, settings } from '../../settings';
import { allyStatus, lowHealth } from '../../play/ally';
import { speaking, voiceActive } from '../../play/voice';
import { openDirectory } from '../../play/visits';

export type PlayerView = { s: Snapshot; p: Player };

function incomingHorde({ config, wave, waves }: Snapshot) {
  const mode = config.mode === ModeId.DailyChallenge ? daily(config.seed).mode : config.mode;
  return hordeWave(mode, wave, waves);
}

export function MissionStatus({ s, p }: PlayerView) {
  const finished = s.phase === 'postmatch',
    voting = s.phase === 'prep' || finished,
    info = pocket.value;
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
          <span class={voting ? 'aqua' : 'honey'}>
            {voting ? (
              s.remaining < 0 ? (
                finished ? (
                  'Victory Secured'
                ) : (
                  'Preparation'
                )
              ) : (
                <>
                  <Clock /> {finished ? 'Results in' : 'Wave in'} {timer(s.remaining / 30)}
                </>
              )
            ) : (
              <>
                <Skull /> {s.toSpawn + s.enemies.length} left
              </>
            )}
          </span>
        </div>
        {finished ? (
          <div class="finishInfo">
            {info?.drops.length
              ? 'Uncollected gear stays behind · ' + info.drops.length + ' left'
              : 'Inspect and equip your gear'}
          </div>
        ) : (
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
        )}
        {!finished && s.modifier != null && s.modifier >= 0 && (
          <small>Wave modifier · {modifiers[s.modifier].name}</small>
        )}
      </div>
      <CoreStatus s={s} p={p} />
      {s.bossIntro > 0 && (
        <Button class="skip" onClick={ready}>
          Skip entrance <kbd>{key('ready')}</kbd>
        </Button>
      )}
      {voting && p.state !== 'extracted' && <ReadyControls s={s} p={p} />}
    </>
  );
}
function ReadyControls({ s, p }: PlayerView) {
  const prep = s.phase === 'prep',
    finished = s.phase === 'postmatch',
    info = pocket.value,
    group = s.players.filter((m) => m.connected && m.state !== 'extracted');
  const gatheringRaid =
    prep && s.config.mode === ModeId.Raid && s.wave === 1 && group.length < modes[ModeId.Raid].min;
  return (
    <div class="readyGroup">
      <button
        class="ready"
        onClick={ready}
        aria-pressed={p.ready}
        disabled={gatheringRaid && !p.ready}
        title={
          p.ready
            ? 'Cancel your vote'
            : 'The first vote starts the timer. Everyone ready advances immediately.'
        }
      >
        {p.ready ? <Check /> : <Swords />}
        {p.ready
          ? 'Cancel Ready'
          : finished
            ? 'Ready to Finish'
            : group.length === 1 && !gatheringRaid
              ? 'Start wave'
              : 'Ready up'}
        <span>
          {group.filter((m) => m.ready).length}/{group.length}
        </span>
        <kbd>{key('ready')}</kbd>
      </button>
      {prep && !!info?.boonOffer?.length && (
        <Button class="draftBoon" onClick={openDraft}>
          <Emblem id={info.boonOffer[0]} /> Choose a boon
        </Button>
      )}
      {gatheringRaid && (
        <button class="raidInvite" onClick={() => go('party')}>
          <Users /> {group.length} / {modes[ModeId.Raid].min} needed · Invite players
        </button>
      )}
      {prep && s.journey && <JourneyControls s={s} />}
    </div>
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
          <PrestigeMark rank={hero.prestige} />
          <b class="truncate">{player.name}</b>
          {prep && !status && player.ready && <Check aria-label="Ready" />}
          <span class="heroLevel">Lv. {hero.level}</span>
        </div>
        <div class="allyHealth">
          {down && <Bar val={player.revive} max={120} color="gold" />}
          {status ? (
            <span>{player.connected ? status : <Reconnecting id={player.id} compact />}</span>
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
export function TopHud({ s, p }: PlayerView) {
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
        {s.players.map((m) =>
          m.id === p.id ? null : <Ally key={m.id} player={m} prep={prep || s.phase === 'postmatch'} />,
        )}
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
                .map((n, i) => (n ? enemyById[i].name + '\u00a0×' + n : ''))
                .filter(Boolean)
                .join(' · ')}
            </small>
            {incomingHorde(s) && (
              <b class="incomingBoss">
                <Skull /> Horde incoming · Double XP
              </b>
            )}
            {!!s.bossCount && (
              <b class="incomingBoss">
                <Crown />{' '}
                {s.waveBoss != null
                  ? maps[s.waveBoss].boss + (s.bossCount > 1 ? ' ×' + s.bossCount : '') + ' incoming'
                  : s.bossCount === 1
                    ? 'Boss incoming'
                    : s.bossCount + ' bosses incoming'}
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
