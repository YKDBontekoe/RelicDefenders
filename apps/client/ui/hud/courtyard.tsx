import { Reconnecting } from '../reconnecting';
import type { Snapshot, Player } from '../../../../packages/sim/types';
import { useState } from 'preact/hooks';
import { EnemyId } from '../../../../packages/content/ids';
import { trainingStart, training, toggleMap, setBuild, capture } from '../../play/controls';
import { Panel, fmt, Button, Art } from '../common';
import { enemies } from '../../../../packages/content';
import { send } from '../../net';
import { PrestigeMark } from '../insignia';
import type { PlayerView } from './status';
import { party, go, openCampaign, pocket, captured } from '../../store';
import { passerby, greetPasserby } from '../../play/street';
import { Castle, ChevronRight, Compass, Mic, MousePointer2 } from 'lucide-preact';
import { openDirectory } from '../../play/visits';
import { speaking, voiceActive } from '../../play/voice';
import { padActive, key, settings } from '../../settings';
import { touchUI } from '../../play/touchViewport';

export function Training({ s, p }: { s: Snapshot; p: Player }) {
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
        {enemies.map((e) => (
          <option value={e.kind}>{e.name}</option>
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
      <Button data-sound="back" onClick={() => (training.value = false)}>
        Close panel
      </Button>
    </Panel>
  );
}
export function Courtyard({ s, p }: PlayerView) {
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
        <button class="roomLink missionLink" onClick={openCampaign}>
          <Compass /> World map
        </button>
        <button class="roomLink" aria-label="Residents & rooms" onClick={() => openDirectory()}>
          Residents & rooms <ChevronRight />
        </button>
        {other.length > 0 && (
          <div class="guests">
            {other.map((m) => (
              <button class="row" onClick={() => go('party')}>
                <Art sheet="heroes" n={m.deck[m.active].classId} />
                <PrestigeMark rank={m.deck[m.active].prestige} />
                <span class="truncate">{m.name}</span>
                {speaking.value.includes(m.id) && <Mic />}
                {!m.connected && (
                  <small>
                    <Reconnecting id={m.id} compact />
                  </small>
                )}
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
        !pocket.value?.promptKind &&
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
      {settings.value.hints &&
        !captured.value &&
        !padActive.value &&
        !pocket.value?.promptKind &&
        !nearby && (
          <button class="lookHint" onClick={() => void capture()}>
            <MousePointer2 />
            Click to look around
          </button>
        )}
    </>
  );
}
