import { tone, resultText } from './summary';
import { Rule, Button, RegionArt } from '../common';
import { useEffect } from 'preact/hooks';
import { settings } from '../../settings';
import { Preview } from '../preview';
import { Check, SkipForward } from 'lucide-preact';
import { modes, difficultyName, battlefield } from '../../../../packages/content';

export function Chest() {
  return (
    <svg class="rdChest" viewBox="0 0 160 116" aria-hidden="true">
      <defs>
        <linearGradient id="rdBrass" x2="0" y2="1">
          <stop stop-color="#fff5a8" />
          <stop offset=".4" stop-color="#ffbf5d" />
          <stop offset="1" stop-color="#964721" />
        </linearGradient>
        <linearGradient id="rdWood" x2="0" y2="1">
          <stop stop-color="#914030" />
          <stop offset=".54" stop-color="#682d28" />
          <stop offset="1" stop-color="#31142b" />
        </linearGradient>
        <radialGradient id="rdGlow">
          <stop stop-color="#fffde7" />
          <stop offset=".55" stop-color="#ffe38b" />
          <stop offset="1" stop-color="#ff9506" stop-opacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="80" cy="104" rx="69" ry="9" fill="#060a18" opacity=".8" />
      <g stroke="#402131" stroke-width="2" stroke-linejoin="round">
        <path d="M22 53 17 26Q19 11 35 10L119 9Q135 9 141 21L143 51Z" fill="url(#rdBrass)" />
        <path d="M27 50 24 27Q25 16 36 16L121 15Q132 16 134 25L136 48Z" fill="#773026" />
        <path d="M36 50 33 30Q33 22 42 22L118 21Q126 21 126 28L128 49Z" fill="#361629" />
        <path d="M15 54 26 45 132 43 146 55 139 98 80 107 21 99Z" fill="url(#rdBrass)" />
        <path d="M22 56 33 49 129 48 140 55 80 65Z" fill="#291c35" />
        <path d="M21 63 80 71 140 63 135 94 79 101 25 94Z" fill="url(#rdWood)" />
        <path d="M28 66 31 94M132 65 129 96M18 78 79 85 143 78" fill="none" stroke="#35192b" />
        <path d="M36 61 47 62 49 102 37 100ZM113 62 124 61 122 100 110 102Z" fill="url(#rdBrass)" />
        <path d="M13 54 79 64 147 54 146 64 79 74 14 64Z" fill="url(#rdBrass)" />
        <path d="M58 67 79 62 102 67 100 84 80 101 60 84Z" fill="url(#rdBrass)" />
        <path d="M66 74 79 67 94 74 79 93Z" fill="#133d4b" />
        <path d="M71 75 79 69 89 75 79 88Z" fill="#4dffec" stroke="#ccfff2" />
      </g>
      <ellipse cx="80" cy="48" rx="75" ry="36" fill="url(#rdGlow)" class="rdGlint" />
      <path d="M28 51 9 18 51 48 52 4 76 41 110 3 104 44 151 25 129 51 80 59Z" fill="#ffe895" opacity=".48" />
      {[
        [31, 23, 4],
        [114, 36, 5],
        [85, 12, 5],
        [57, 46, 3],
        [145, 12, 3],
      ].map(([x, y, r]) => (
        <path
          key={x}
          transform={'translate(' + x + ' ' + y + ') scale(' + r + ')'}
          fill="#fff5be"
          d="M0 -1.6 .24 -.28 1 0 .24 .3 0 1.6 -.24 .3 -1 0 -.24 -.28Z"
        />
      ))}
    </svg>
  );
}

export function Title({ result, className = '' }: { result: string; className?: string }) {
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
          <Check /> Rewards secured
        </div>
        <Button accent="gold" onClick={skip}>
          Open chest <SkipForward />
        </Button>
      </div>
    </div>
  );
}

export function Banner({ map, mode, difficulty }: { map: number; mode: number; difficulty: number }) {
  return (
    <div class="rdRegion">
      <RegionArt map={map} mode={mode} />
      <div>
        <small>
          {modes[mode].name} · {difficultyName(difficulty)}
        </small>
        <h2>{battlefield(map, mode).name}</h2>
      </div>
    </div>
  );
}
