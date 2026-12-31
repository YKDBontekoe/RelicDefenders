import { useState } from 'preact/hooks';
import { Castle, RefreshCw, Signal, Trees, Users } from 'lucide-preact';
import { difficulties, difficultyName, indoorMaps, maps, modes } from '../../../../packages/content';
import { ModeId } from '../../../../packages/content/ids';
import { campaignAccess } from '../../../../packages/progression';
import { canTravel, type Visibility } from '../../../../packages/contracts';
import {
  busy,
  fail,
  me,
  party,
  pingMs,
  presence,
  previousRoom,
  privacy,
  realm,
  statusMs,
  updateSocial,
} from '../../store';
import { changeParty, join } from '../../net';
import { Button, Head, IconButton, RegionArt } from '../common';
import { matches, noFilters, lockReason, privacyLabels, roomStatus, roomLocation } from './filters';

export function VisibilityPicker() {
  const g = party.value;
  return (
    <select
      aria-label="Party visibility"
      value={g?.visibility ?? privacy.value}
      disabled={!!g && g.leader !== me().id}
      onChange={(e) => {
        const visibility = e.currentTarget.value as Visibility;
        if (g) changeParty({ visibility });
        else privacy.value = visibility;
      }}
    >
      <option value="private">Private · invite only</option>
      <option value="friends">Friends only</option>
      <option value="public">Public</option>
    </select>
  );
}

export function PartySettings() {
  const [name, setName] = useState('');
  const group = party.value!;
  const custom = !!group.name && group.name !== group.host + '’s party';
  const reset = custom && !name.trim();
  return (
    <form
      class="row partySettings"
      onSubmit={(e) => {
        e.preventDefault();
        changeParty({ name });
        setName('');
      }}
    >
      <VisibilityPicker />
      <input
        class="grow"
        maxLength={24}
        aria-label="Party name"
        placeholder="Rename party"
        value={name}
        onInput={(e) => setName(e.currentTarget.value)}
      />
      <Button
        type="submit"
        disabled={!reset && !name.trim()}
        title={reset ? 'Use the leader’s name' : undefined}
      >
        {reset ? 'Reset name' : 'Rename'}
      </Button>
    </form>
  );
}

function PartyFilters({ query, set }: { query: typeof noFilters; set: (next: typeof noFilters) => void }) {
  return (
    <div class="partyFilters">
      <input
        type="search"
        aria-label="Find a party"
        placeholder="Party or leader"
        value={query.search}
        onInput={(e) => set({ ...query, search: e.currentTarget.value })}
      />
      <select
        value={query.mode}
        aria-label="Activity"
        onChange={(e) => set({ ...query, mode: +e.currentTarget.value })}
      >
        <option value={-1}>All activities</option>
        {modes.map((m, i) => (
          <option value={i}>{m.name}</option>
        ))}
      </select>
      <select
        value={query.map}
        aria-label="Map"
        onChange={(e) => set({ ...query, map: e.currentTarget.value })}
      >
        <option value="">All maps</option>
        <option value="Headquarters">Headquarters</option>
        <option value="Open World">Open World</option>
        {[...maps, ...indoorMaps].map(({ name }) => (
          <option value={name}>{name}</option>
        ))}
      </select>
      <select
        value={query.difficulty}
        aria-label="Difficulty"
        onChange={(e) => set({ ...query, difficulty: +e.currentTarget.value })}
      >
        <option value={-1}>Any difficulty</option>
        {difficulties.map((d, i) => (
          <option value={i}>{d.name}</option>
        ))}
      </select>
      <select
        value={query.seats}
        aria-label="Available slots"
        onChange={(e) => set({ ...query, seats: +e.currentTarget.value })}
      >
        <option value={0}>All sizes</option>
        {Array.from({ length: 7 }, (_, i) => (
          <option value={i + 1}>{i + 1}+ free</option>
        ))}
      </select>
    </div>
  );
}
export function PartyBrowser() {
  const [query, set] = useState(noFilters);
  const access = campaignAccess(me());
  const current = party.value ?? previousRoom.value;
  const switching = !!current;
  const safe = !current || canTravel(current);
  const ping = (party.value && pingMs.value) || statusMs.value;
  const rooms = presence.value.rooms
    .filter((r) => r.id !== current?.id && matches(r, query))
    .sort((a, b) => Number(!!b.joinable) - Number(!!a.joinable));
  return (
    <section class="partyBrowser stack grow" aria-label="Party browser">
      <Head
        extra={
          <div class="row">
            {ping > 0 && (
              <span
                class="serverPing"
                title={party.value && pingMs.value ? 'Game server round trip' : 'Party list response time'}
              >
                <Signal /> {ping} ms
              </span>
            )}
            <IconButton title="Refresh parties" onClick={() => void updateSocial().catch(fail)}>
              <RefreshCw />
            </IconButton>
          </div>
        }
      >
        Party browser · {realm.value === 'seasonal' ? 'Seasonal' : 'Eternal'}
      </Head>
      <PartyFilters query={query} set={set} />
      {!safe && <small class="honey">Finish this encounter before switching parties.</small>}
      <div class="scroll stack grow">
        {!rooms.length && (
          <div class="partyEmpty">
            <Users />
            <h3>No matching parties</h3>
            {query === noFilters ? (
              <p>Host a public party or invite a friend to play together.</p>
            ) : (
              <Button onClick={() => set(noFilters)}>Clear filters</Button>
            )}
          </div>
        )}
        {rooms.map((r) => {
          const d = r.choice,
            hq = d.mode === ModeId.Headquarters,
            field = d.mode === ModeId.Frontier;
          const locked = lockReason(r, access);
          const full = r.size >= r.limit;
          const closed = r.joinable === false || ['postmatch', 'victory', 'defeat'].includes(r.phase);
          return (
            <div class="row playerCard" key={r.id}>
              {hq ? (
                <Castle class="honey" />
              ) : field ? (
                <Trees class="aqua" />
              ) : (
                <RegionArt map={r.currentMap ?? d.map} mode={d.mode} size={48} />
              )}
              <div class="grow">
                <h3>{r.name || r.host + '’s party'}</h3>
                <small>
                  Led by {r.host} · {r.size}/{r.limit} · {privacyLabels[r.visibility]}
                </small>
                {!hq && !field && (
                  <small>
                    {modes[d.mode].name} · {roomLocation(r)} · {difficultyName(d.difficulty)}
                  </small>
                )}
                <small class="aqua">{roomStatus(r)}</small>
                {locked && <small class="honey">{locked}</small>}
              </div>
              <Button
                disabled={!!busy.value || !safe || !!locked || full || closed}
                onClick={() => void join(r.id)}
              >
                {full ? 'Full' : closed ? 'Closed' : locked ? 'Locked' : switching ? 'Switch' : 'Join'}
              </Button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
