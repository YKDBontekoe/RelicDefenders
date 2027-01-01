import { party, me, snap, back, go, ask, openCampaign } from '../../store';
import { battlefield, modes, difficultyName, abilities, companionOf } from '../../../../packages/content';
import { ModeId } from '../../../../packages/content/ids';
import { Button, Art, IconButton, Panel } from '../common';
import { vote, leave } from '../../net';
import type { Player, Snapshot } from '../../../../packages/sim/types';
import { wheelChoice, choices, pickWheel, cancel, capture } from '../../play/controls';
import { Backpack, Check, Hammer, Map as MapIcon, Users, Settings, X } from 'lucide-preact';
import { Insignia } from '../insignia';
import { padActive, padKey } from '../../settings';
import { openDirectory } from '../../play/visits';

export function Proposal() {
  const group = party.value;
  const v = group?.proposal;
  if (!group || !v) return null;
  const home = v.choice.mode === ModeId.Headquarters;
  return (
    <div class="vote glass">
      <p>
        {home
          ? 'Return to Headquarters together?'
          : v.choice.mode === ModeId.Frontier
            ? 'Travel together to the Open World?'
            : 'Travel together to ' + battlefield(v.choice.map, v.choice.mode).name + '?'}
      </p>
      <b>
        {home
          ? group.host + '’s castle'
          : v.choice.mode === ModeId.Frontier
            ? 'Eternal'
            : modes[v.choice.mode].name + ' · ' + difficultyName(v.choice.difficulty)}{' '}
        · {v.yes.length}/{group.size}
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
  const finished = match.phase === 'postmatch';
  const labels = match.frontier
    ? choices.map((name, i) => (i === 0 ? 'Records' : i === 2 ? 'Local map' : name))
    : finished
      ? choices.map((name, i) => (i === 1 ? 'Inventory' : name))
      : choices;
  const readyLabel = match.frontier
    ? 'Castle, travel and siege details'
    : match.bossIntro
      ? 'Skip introduction'
      : match.phase !== 'prep' && !finished
        ? 'During preparation'
        : player.ready
          ? 'Cancel Ready'
          : finished
            ? 'Ready to Finish'
            : 'Prepare for the wave';
  const details = [
    readyLabel,
    finished ? 'Inspect and equip gear' : 'Choose a defense',
    'Plan your route',
    player.deck.length > 1 ? 'Switch to ' + next.name : 'One hero in deck',
    abilities[hero.ultimate].name,
    companionOf(hero.pet, hero.form)?.name ?? 'No companion equipped',
    'Manage your group',
    'Game preferences',
  ];
  const marks = [
    <Check />,
    finished ? <Backpack /> : <Hammer />,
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
          <strong>{labels[selected]}</strong>
          <span>{details[selected]}</span>
        </div>
        {labels.map((name, i) => (
          <button
            class="wheelAction"
            disabled={finished && (i === 4 || i === 5)}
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
        title={
          s?.frontier ? 'Open World' : ((s && battlefield(s.map, s.config.mode)?.name) ?? 'Headquarters')
        }
        kicker={
          s?.paused
            ? 'Mission paused'
            : s?.phase === 'combat'
              ? 'The wave continues'
              : 'Online · simulation continues'
        }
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
          <div class="grid">
            {s?.phase === 'fortress' && (
              <>
                <Button onClick={openCampaign}>World map</Button>
                <Button onClick={() => openDirectory()}>Residents & rooms</Button>
              </>
            )}
            <Button onClick={() => go('inventory')}>Inventory</Button>
            <Button onClick={() => go('skills')}>Skills</Button>
            <Button onClick={() => go('help')}>Field guide</Button>
            <Button onClick={() => go('settings')}>Settings</Button>
          </div>
          {s?.phase === 'prep' && !s.frontier && s.wave === 1 && (
            <Button onClick={() => go('world')}>Change mission</Button>
          )}
          <Button
            onClick={() => {
              if (
                s?.frontier &&
                s.frontier.assaults.some((q) => q.participants.some((d) => d.id === me().id))
              ) {
                ask(
                  'Leave the defense?',
                  'The siege continues while you are away. If the core falls, the castle and all unclaimed rewards will be lost.',
                  'Return to camp',
                  () => void leave(),
                );
              } else if (s?.phase === 'fortress' || s?.frontier) void leave();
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
