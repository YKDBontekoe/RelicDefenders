import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { ArrowUpRight, CornerDownLeft, Hammer, MessageCircle, MoveRight, Trophy } from 'lucide-preact';
import { npcs, FacilityId, residentRoomName } from '../../../packages/content';
import { type Prompt, compactPrompt, promptResident } from '../play/prompts';
import { facility, interactOnce } from '../play/controls';
import { dismiss, visit } from '../play/visits';
import { go, me, release } from '../store';
import { cancelKey, key, padActive, padKey } from '../settings';
import { residentLine } from '../play/sound';
import './residents.css';
import { economy, regions } from '../../../packages/progression';
import { Preview } from './preview';

// These two field notes are text only. Keep all recorded topics and cue indices intact.
function materialsAdvice(index: number) {
  const ratio = economy.mira.exchange;
  if (index === FacilityId.Blacksmith)
    return {
      question: 'Which metal do I bring?',
      reply:
        'Look at the region stamped on your gear. I need its own material to work it. Short of ' +
        regions[0] +
        '? Salvage a spare from the Keep, or trade ' +
        ratio +
        ' spare materials for one at Mira’s.',
    };
  if (index === FacilityId.Marketplace)
    return {
      question: 'How do I swap materials?',
      reply:
        'Bring me ' +
        ratio +
        ' materials from the same region and pick one from another. Brann needs the material from your gear’s home region. Crown Shards stay in your wallet.',
    };
}
export function Conversation({ index }: { index: number }) {
  const npc = npcs[index];
  const closed =
    index !== FacilityId.Outskirts
      ? ''
      : !release.value?.openWorld
        ? 'The road is closed on this server.'
        : me().realm !== 'eternal'
          ? 'Switch to Eternal in camp to take the road.'
          : '';
  const [topic, choose] = useState(-1);
  const [opening] = useState(() => Math.floor(Math.random() * (npc.greetings?.length ?? 1)));
  const cue = topic === -1 ? opening : topic + (npc.greetings?.length ?? 1);
  const note = materialsAdvice(index);
  const topics = note ? [...npc.topics, note] : npc.topics;
  const voiced = topic < npc.topics.length;
  const first = useRef<HTMLButtonElement>(null);
  // Set focus before the next gamepad frame can move it to a topic.
  useLayoutEffect(() => {
    first.current?.focus({ preventScroll: true });
  }, [index]);
  useEffect(() => (voiced ? residentLine(index, cue) : undefined), [index, cue, voiced]);
  const line = topic === -1 ? (npc.greetings?.[opening] ?? npc.greeting) : topics[topic].reply;
  return (
    <div class="conversation" role="dialog" aria-modal="true" aria-label={npc.name}>
      <Preview />
      <div class="speech">
        <div class="speakerTitle">
          <span>{residentRoomName(index)}</span>
          <h1>{npc.name}</h1>
          {npc.role !== residentRoomName(index) && <small>{npc.role}</small>}
        </div>
        <blockquote key={topic} aria-live="polite">
          {line}
        </blockquote>
        <div class="answers">
          <button
            class="serviceChoice"
            aria-disabled={!!closed}
            onClick={() => !closed && facility(index)}
            ref={first}
          >
            <MoveRight />
            <span>{closed || npc.action}</span>
            {padActive.value ? <kbd>{padKey(0)}</kbd> : <CornerDownLeft />}
          </button>
          {index === FacilityId.DefenseWorkshop && (
            <button class="serviceChoice" onClick={() => go('cores')}>
              <Hammer />
              <span>Open and tune cores</span>
            </button>
          )}
          {index === FacilityId.TrophyHall && (
            <button class="serviceChoice" onClick={() => go('rankings')}>
              <Trophy />
              <span>Daily rankings</span>
            </button>
          )}
          {topics.map((choice, i) => (
            <button onClick={() => choose(i === topic ? -1 : i)} aria-pressed={i === topic}>
              <MessageCircle />
              <span>{choice.question}</span>
            </button>
          ))}
          <button class="goodbye" data-sound="back" aria-label="Farewell" onClick={dismiss}>
            <ArrowUpRight />
            <span>Farewell</span>
            <kbd>{cancelKey()}</kbd>
          </button>
        </div>
      </div>
    </div>
  );
}
export function VisitFade() {
  const trip = visit.value;
  return trip ? (
    <div class="visitFade" role="status">
      <span>{residentRoomName(trip.index)}</span>
    </div>
  ) : null;
}
export function MeetPrompt({ prompt: info }: { prompt: Prompt }) {
  const person = promptResident(info);
  const { prompt, promptKind } = info;
  if (promptKind === 'siege')
    return (
      <button class="interact meet" aria-label={prompt} onClick={interactOnce}>
        <kbd>{key('use')}</kbd>
        <span>
          {prompt}
          <small>Four maps · Four waves</small>
        </span>
      </button>
    );
  if (!person)
    return (
      <div class="interact glass">
        <kbd>{key('use')}</kbd> {prompt}
      </div>
    );
  const label = compactPrompt(info);
  return (
    <button class="interact meet" aria-label={label} onClick={interactOnce}>
      <kbd>{key('use')}</kbd>
      <span>
        {label}
        <small>{person.role}</small>
      </span>
    </button>
  );
}
