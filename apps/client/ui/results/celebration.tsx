import { tone, resultText } from './summary';
import { Rule, Button } from '../common';
import { useEffect } from 'preact/hooks';
import { settings } from '../../settings';
import { Preview } from '../preview';
import { Check, SkipForward } from 'lucide-preact';

function Title({ result, className = '' }: { result: string; className?: string }) {
  return (
    <div class={'rdOutcome ' + className + ' ' + tone(result)}>
      <Rule>◆</Rule>
      <h1>{resultText[result] ?? result}</h1>
      <Rule>◆</Rule>
    </div>
  );
}

export function Celebration({ skip }: { skip: () => void }) {
  useEffect(() => {
    const timerId = window.setTimeout(skip, 3400);
    const handler = (event: KeyboardEvent) => {
      if (['Enter', 'Escape', 'Space', settings.peek().bindings.ready].includes(event.code)) {
        event.preventDefault();
        event.stopPropagation();
        skip();
      }
    };
    window.addEventListener('keydown', handler, true);
    return () => {
      window.clearTimeout(timerId);
      window.removeEventListener('keydown', handler, true);
    };
  }, [skip]);
  return (
    <div class="rdCelebrate events" onClick={skip}>
      <Preview />
      <Title result="victory" />
      <div class="rdCelebrateFoot">
        <div class="kicker">
          <Check /> Mission complete
        </div>
        <Button accent="gold" onClick={skip}>
          View report <SkipForward />
        </Button>
      </div>
    </div>
  );
}
