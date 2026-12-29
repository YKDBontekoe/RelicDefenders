import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { ArrowUpRight, CornerDownLeft, MessageCircle, MoveRight } from 'lucide-preact';
import { facilities, npcs } from '../../../packages/content';
import { type Prompt, compactPrompt, promptResident } from '../play/prompts';
import { facility, interactOnce } from '../play/controls';
import { dismiss, visit } from '../play/visits';
import { cancelKey, key, padActive, padKey } from '../settings';
import { residentLine } from '../play/sound';
import './residents.css';
import { Preview } from './preview';

export function Conversation({ index }: { index: number }) {
  const npc = npcs[index];
  const [topic, choose] = useState(-1);
  const [opening] = useState(() => Math.floor(Math.random() * (npc.greetings?.length ?? 1)));
  const cue = topic === -1 ? opening : topic + (npc.greetings?.length ?? 1);
  const first = useRef<HTMLButtonElement>(null);
  // Set focus before the next gamepad frame can move it to a topic.
  useLayoutEffect(() => {
    first.current?.focus({ preventScroll: true });
  }, [index]);
  useEffect(() => residentLine(index, cue), [index, cue]);
  const line = topic === -1 ? (npc.greetings?.[opening] ?? npc.greeting) : npc.topics[topic].reply;
  return (
    <div class="conversation" role="dialog" aria-modal="true" aria-label={npc.name}>
      <Preview />
      <div class="speech">
        <div class="speakerTitle">
          <span>{facilities[index].name}</span>
          <h1>{npc.name}</h1>
          {npc.role !== facilities[index].name && <small>{npc.role}</small>}
        </div>
        <blockquote key={topic} aria-live="polite">
          {line}
        </blockquote>
        <div class="answers">
          <button class="serviceChoice" onClick={() => facility(index)} ref={first}>
            <MoveRight />
            <span>{npc.action}</span>
            {padActive.value ? <kbd>{padKey(0)}</kbd> : <CornerDownLeft />}
          </button>
          {npc.topics.map((choice, i) => (
            <button onClick={() => choose(i === topic ? -1 : i)} aria-pressed={i === topic}>
              <MessageCircle />
              <span>{choice.question}</span>
            </button>
          ))}
          <button class="goodbye" aria-label="Farewell" onClick={dismiss}>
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
      <span>{facilities[trip.index].name}</span>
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
