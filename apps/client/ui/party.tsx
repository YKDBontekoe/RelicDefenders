import { ModeId } from '../../../packages/content/ids';
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  ArrowRight,
  Castle,
  Check,
  Crown,
  Eye,
  Link2,
  LogOut,
  MessageCircle,
  Mic,
  MicOff,
  RefreshCw,
  Send,
  Swords,
  UserPlus,
  Users,
} from 'lucide-preact';
import { battlefield, classes, difficultyName, modes } from '../../../packages/content';
import {
  affixText,
  campaignAccess,
  campaignLock,
  effects,
  slotNames,
  tiers,
} from '../../../packages/progression';
import type { Visibility } from '../../../packages/contracts';
import {
  ask,
  back,
  copy,
  fail,
  go,
  inspect,
  inspected,
  interact,
  link,
  me,
  messages,
  party,
  presence,
  previousRoom,
  privacy,
  realm,
  snap,
  social,
  updateSocial,
} from '../store';
import { key, settings } from '../settings';
import { chat, headquarters, join, leave } from '../net';
import { speaking, toggleVoice, voiceActive } from '../play/voice';
import {
  Art,
  Button,
  Head,
  IconButton,
  ItemArt,
  Panel,
  RegionArt,
  Rule,
  Shell,
  Tabs,
  Tool,
  useScene,
} from './common';
import { Friends } from './community';
import './party.css';
function GroupChat() {
  const [text, update] = useState('');
  const log = useRef<HTMLDivElement>(null);
  const entries = messages.value;
  useEffect(() => {
    const v = log.current;
    if (v) v.scrollTop = v.scrollHeight;
  }, [entries]);
  return (
    <>
      <div class="scroll partyLog grow" ref={log} role="log">
        {!entries.length && <p>No messages in this party yet.</p>}
        {entries.map((m) => (
          <div>
            <b class="aqua">{m.name}</b> {m.text}
          </div>
        ))}
      </div>
      <form
        class="row"
        onSubmit={(e) => {
          e.preventDefault();
          chat(text.trim());
          update('');
        }}
      >
        <input
          class="grow"
          maxLength={230}
          aria-label="Message party"
          placeholder="Message party"
          autoComplete="off"
          value={text}
          onInput={(e) => update(e.currentTarget.value)}
        />
        <Button type="submit" disabled={!text.trim()}>
          <Send />
          Send
        </Button>
      </form>
    </>
  );
}
function ActiveParty() {
  const g = party.value!,
    s = snap.value;
  const [tab, set] = useState(0);
  const hq = g.choice.mode === ModeId.Headquarters;
  const open =
    !!s &&
    (s.phase === 'fortress' ||
      s.phase === 'victory' ||
      s.phase === 'defeat' ||
      (s.phase === 'prep' && s.wave === 1));
  return (
    <>
      <div class="row between">
        <div class="grow">
          <div class="kicker">
            {g.visibility} · {g.size} / {g.limit}
          </div>
          <h2>{hq ? 'Headquarters' : battlefield(g.choice.map, g.choice.mode).name}</h2>
        </div>
        <Button accent="teal" onClick={() => void copy(link())}>
          <Link2 />
          Copy party link
        </Button>
      </div>
      <Tabs tabs={['Members', 'Party chat', 'Voice']} value={tab} onChange={set} />
      {tab === 0 ? (
        <div class="scroll stack tight grow">
          {s?.players.map((m) => (
            <div class="row playerCard" key={m.id}>
              <Art sheet="heroes" n={m.deck[m.active].classId} />
              <div class="grow">
                <div class="row">
                  <b>
                    {m.name}
                    {m.id === me().id ? ' · You' : ''}
                  </b>
                  {g.leader === m.id && <Crown class="honey" />}
                  {m.ready && <Check class="leaf" />}
                  {g.voice.includes(m.id) && <Mic class={speaking.value.includes(m.id) ? 'aqua' : 'muted'} />}
                </div>
                <small>
                  {m.connected
                    ? m.deck[m.active].name +
                      ' · ' +
                      classes[m.deck[m.active].classId].name +
                      ' · Lv. ' +
                      m.deck[m.active].level
                    : 'Reconnecting'}
                </small>
              </div>
              <IconButton title={'Inspect ' + m.name} onClick={() => void inspect(m.id)}>
                <Eye />
              </IconButton>
            </div>
          ))}
          <p>
            {g.visibility === 'friends'
              ? 'Only the leader’s friends can join this party.'
              : g.visibility === 'private'
                ? 'Anyone with a current link can join. Links change every 30 minutes or when the leader changes.'
                : 'This party is visible in the lobby browser.'}
          </p>
        </div>
      ) : tab === 1 ? (
        <GroupChat />
      ) : (
        <div class="scroll stack grow">
          <Head>Proximity voice</Head>
          <p>
            Enabling voice connects your microphone to other voice participants in this party. Nearby allies
            sound louder. Voice uses a direct connection and can reveal your network address to them.
          </p>
          <p>
            {settings.value.push
              ? 'Hold ' + key('pushVoice') + ' while playing to talk.'
              : 'Open microphone is selected.'}{' '}
            Leaving the party disconnects voice.
          </p>
          <Button onClick={() => void toggleVoice()} accent={voiceActive.value ? 'red' : 'teal'}>
            {voiceActive.value ? (
              <>
                <MicOff />
                Disconnect voice
              </>
            ) : (
              <>
                <Mic />
                Enable microphone
              </>
            )}
          </Button>
          <Button onClick={() => go('settings')}>Audio settings</Button>
          <small>{g.voice.length} voice participants</small>
          {g.voice.map((id) => (
            <b class={speaking.value.includes(id) ? 'aqua' : ''}>
              <Mic /> {s?.players.find((m) => m.id === id)?.name}
            </b>
          ))}
        </div>
      )}
      {open && (
        <div class="row">
          <Button class="grow" onClick={() => go('world')}>
            <Swords />
            Choose mission
          </Button>
          {!hq && <Button onClick={() => void headquarters()}>Headquarters</Button>}
        </div>
      )}
      <div class="row between">
        <Button
          onClick={() =>
            ask(
              'Leave this party?',
              'Return to camp. Any unprotected, unbanked loot from a risky run will be lost.',
              'Leave',
              () => void leave(),
            )
          }
        >
          <LogOut />
          Leave party
        </Button>
        <Button accent="gold" onClick={back}>
          Return
          <ArrowRight />
        </Button>
      </div>
    </>
  );
}
function Lobby() {
  const access = campaignAccess(me());
  const [filter, set] = useState(''),
    [mode, choose] = useState(-1);
  const rooms = presence.value.rooms.filter(
    (r) =>
      (mode === -1 || r.choice.mode === mode) &&
      (!filter ||
        (r.host + ' ' + (battlefield(r.choice.map, r.choice.mode)?.name ?? 'Headquarters'))
          .toLowerCase()
          .includes(filter.toLowerCase())),
  );
  const prior = previousRoom.value;
  return (
    <>
      <div class="row between">
        <h2>Start a party</h2>
        <select
          aria-label="Party visibility"
          value={privacy.value}
          onChange={(e) => (privacy.value = e.currentTarget.value as Visibility)}
        >
          <option value="private">Invite only</option>
          <option value="friends">Friends only</option>
          <option value="public">Public</option>
        </select>
      </div>
      <p>Choose your destination to host. Share the link from the Party menu once you arrive.</p>
      {prior ? (
        <Button accent="teal" onClick={() => void join(prior.id)}>
          Rejoin {prior.host}
        </Button>
      ) : (
        <div class="grid">
          <Button accent="gold" class="cta" onClick={() => go('world')}>
            <Swords />
            World map
          </Button>
          <Button class="cta" onClick={() => void headquarters()}>
            <Castle />
            Headquarters
          </Button>
        </div>
      )}
      <Rule />
      <Head
        extra={
          <IconButton title="Refresh parties" onClick={() => void updateSocial().catch(fail)}>
            <RefreshCw />
          </IconButton>
        }
      >
        Join a party · {realm.value === 'seasonal' ? 'Seasonal' : 'Eternal'}
      </Head>
      <div class="row">
        <input
          type="search"
          class="grow"
          aria-label="Find a party"
          placeholder="Find host or map"
          value={filter}
          onInput={(e) => set(e.currentTarget.value)}
        />
        <select value={mode} aria-label="Activity" onChange={(e) => choose(+e.currentTarget.value)}>
          <option value={-1}>All activities</option>
          {modes.map((m, i) => (
            <option value={i}>{m.name}</option>
          ))}
        </select>
      </div>
      <div class="scroll stack grow">
        {!rooms.length && (
          <div class="partyEmpty">
            <Users />
            <h3>No matching parties</h3>
            <p>Open a public room or invite a friend to play together.</p>
          </div>
        )}
        {rooms.map((r) => {
          const d = r.choice,
            locked = campaignLock(access, d),
            full = r.size >= r.limit;
          return (
            <div class="row playerCard">
              {d.mode === ModeId.Headquarters ? (
                <Castle class="honey" />
              ) : (
                <RegionArt map={d.map} mode={d.mode} size={58} />
              )}
              <div class="grow">
                <h3>
                  {r.host} · {r.size}/{r.limit}
                </h3>
                <small>
                  {modes[d.mode].name}
                  {d.mode !== ModeId.Headquarters
                    ? ' · ' + battlefield(d.map, d.mode).name + ' · ' + difficultyName(d.difficulty)
                    : ''}
                </small>
                <small>
                  {r.visibility} · {r.phase}
                  {d.mode !== ModeId.Headquarters ? ' · Wave ' + r.wave : ''}
                </small>
                {locked && <small class="honey">{locked}</small>}
              </div>
              <Button
                disabled={!!locked || full || ['victory', 'defeat'].includes(r.phase)}
                onClick={() => void join(r.id)}
              >
                {locked ? 'Locked' : full ? 'Full' : 'Join'}
              </Button>
            </div>
          );
        })}
      </div>
    </>
  );
}
export function PartyScreen() {
  return (
    <Shell title="Party & friends" class="dark partyScreen" panes={['Party', 'Friends & trades']}>
      <Panel class="partyMain">{party.value ? <ActiveParty /> : <Lobby />}</Panel>
      <Panel class="grow friendsPanel">
        <Friends />
      </Panel>
    </Shell>
  );
}
export function Inspect() {
  const data = inspected.value!;
  const [idx, choose] = useState(0),
    [tab, setTab] = useState(0);
  const hero = data.deck[idx];
  const w = hero?.weapons[0];
  const pet = hero?.pet;
  const friend = social.value?.friends.some((p) => p.id === data.id);
  const canAdd = !friend && data.id !== me().id && !social.value?.outgoing.some((p) => p.id === data.id);
  const home = presence.value.rooms.find(
    (r) => r.leader === data.id && r.choice.mode === ModeId.Headquarters,
  );
  useScene(
    hero
      ? {
          mode: 'hero',
          hero: {
            classId: hero.classId,
            appearance: hero.appearance,
            weapon: w?.id,
            element: w?.element,
            skin: w?.skin,
            pet: pet
              ? { kind: pet.id, stage: pet.stage, accessory: pet.accessory, rare: pet.rare }
              : undefined,
          },
        }
      : { mode: 'camp', heroes: [] },
  );
  return (
    <Shell title="Inspect player" gallery={!!hero} panes={hero ? ['Heroes', 'Loadout'] : ['Heroes']}>
      <Panel class="rail" title={data.name} kicker={data.realm + ' · ' + data.code}>
        <div class="scroll stack grow">
          {data.deck.map((h, i) => (
            <button class="listrow" aria-pressed={i === idx} onClick={() => choose(i)}>
              <Art sheet="heroes" n={h.classId} />
              <div>
                <b>{h.name}</b>
                <small>
                  {classes[h.classId].name} · {h.level}
                </small>
              </div>
            </button>
          ))}
          {!hero && <p>No hero in this realm yet.</p>}
          <Rule />
          <small>
            Headquarters · {data.home.decor.length} decorations · {data.pets.length} roaming companions
          </small>
          {data.shop && <p>Shop · {data.shop}</p>}
          {home && !party.value && <Button onClick={() => void join(home.id)}>Visit headquarters</Button>}
          {canAdd && (
            <Button
              onClick={() => void interact({ type: 'request', code: data.code }, 'Friend request sent')}
            >
              <UserPlus />
              Add friend
            </Button>
          )}
          {friend && (
            <Button onClick={() => go('party')}>
              <MessageCircle />
              Party & friends
            </Button>
          )}
        </div>
      </Panel>
      {hero && (
        <Panel class="wide" title={hero.name}>
          <Tabs tabs={['Equipment', 'Build']} value={tab} onChange={setTab} />
          <div class="scroll stack grow">
            {tab === 0 ? (
              data.gear[idx].map((g) => (
                <div class="stack tight">
                  <div class="row">
                    <ItemArt gear={g} />
                    <div>
                      <b style={{ color: tiers[g.tier].color }}>{g.name}</b>
                      <small>
                        {slotNames[g.slot]} · {tiers[g.tier].name} · Lv. {g.level}
                      </small>
                    </div>
                  </div>
                  {g.affixes.map((a) => (
                    <small>{affixText(a)}</small>
                  ))}
                  {g.effects.map((i) => (
                    <p>{effects[i].name}</p>
                  ))}
                </div>
              ))
            ) : (
              <>
                <Head>Abilities</Head>
                {[...hero.abilities, hero.ultimate].map((a) => (
                  <Tool kind="abilities" n={a.id} />
                ))}
                <Head>Defenses</Head>
                {hero.defenses.map((a) => (
                  <Tool kind="defenses" n={a.id} />
                ))}
                {pet && <Tool kind="pets" n={pet.id} />}
              </>
            )}
          </div>
        </Panel>
      )}
    </Shell>
  );
}
