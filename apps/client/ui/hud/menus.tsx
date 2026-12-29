import { party, me, snap, back, go, ask } from '../../store';
import { battlefield, modes, difficultyName, abilities, pets } from '../../../../packages/content';
import { Button, Art, IconButton, Panel } from '../common';
import { vote, leave } from '../../net';
import type { Player, Snapshot } from '../../../../packages/sim/types';
import { wheelChoice, choices, pickWheel, cancel, capture } from '../../play/controls';
import { Check, Hammer, Map as MapIcon, Users, Settings, X } from 'lucide-preact';
import { Insignia } from '../insignia';
import { padActive, padKey } from '../../settings';
import { openDirectory } from '../../play/visits';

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
        <Button data-pad-dismiss="" onClick={() => vote(false)}>
          Decline
        </Button>
        <Button disabled={v.yes.includes(me().id)} accent="teal" onClick={() => vote(true)}>
          Accept
        </Button>
      </div>
    </div>
  );
}

export function CommandWheel({ player, match }: { player: Player; match: Snapshot }) {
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
