import { me, codexTarget, orbit, go } from '../store';
import { useState } from 'preact/hooks';
import { type Category, groups, JournalIcon } from './journal/entries';
import { matchingEntries, isKnown, secret } from './journal/filter';
import { codex, collectionPercent, type Discovery } from '../../../packages/progression';
import { Shell, Button, Panel, Head, Bar, Tabs } from './common';
import { Trophy, Bookmark, Check, ChevronRight } from 'lucide-preact';
import { SearchFilter, NoItems } from './buildsCommon';
import { CollectionAwards } from './journal/actions';
import { CodexPreview } from './journal/preview';
import './builds.css';
import './journal.css';

export { Challenges } from './journal/challenges';
export function Codex() {
  const p = me();
  const [term, search] = useState(''),
    [category, choose] = useState<Category | ''>(''),
    [tab, show] = useState(0);
  const options = matchingEntries(p, term, category, tab);
  const d = options.find((v) => v.id === codexTarget.value) ?? options[0];
  const score = collectionPercent(p);
  const pick = (entry: Discovery) => {
    codexTarget.value = entry.id;
    orbit.yaw = orbit.pitch = 0;
  };
  const move = (step: number) => pick(options[(options.indexOf(d) + options.length + step) % options.length]);
  return (
    <Shell
      title="Codex"
      panes={d ? ['Collection', 'Details'] : ['Collection']}
      gallery={!!d}
      class={'buildScreen journal ' + (!d ? 'dark' : '')}
      tools={
        <Button accent="bare" onClick={() => go('challenges')}>
          <Trophy />
          Challenges
        </Button>
      }
    >
      <Panel class="buildRail">
        <Head
          extra={
            <small>
              {(p.collection ?? p.discovered).length} / {codex.length}
            </small>
          }
        >
          Account collection
        </Head>
        <Bar val={score} color="gold" />
        <SearchFilter value={term} change={search} label="Search names, sources or maps" />
        <select
          aria-label="Codex category"
          value={category}
          onChange={(e) => choose(e.currentTarget.value as Category | '')}
        >
          <option value="">All categories · {score}%</option>
          {groups.map((key) => (
            <option value={key}>
              {key} · {collectionPercent(p, key)}%
            </option>
          ))}
        </select>
        <Tabs value={tab} onChange={show} tabs={['All', 'Missing', 'Tracked ' + p.tracked.length, 'Known']} />
        {options.length ? (
          <div class="scroll grow stack tight" key={term + category + tab}>
            {options.map((entry) => (
              <button
                type="button"
                class="buildItem"
                key={entry.id}
                aria-pressed={entry === d}
                data-open-pane="1"
                onClick={() => pick(entry)}
              >
                <JournalIcon entry={entry} hidden={!isKnown(p, entry)} />
                <div class="grow">
                  <b>{secret(p, entry) ? 'Hidden achievement' : entry.name}</b>
                  <small>{entry.category}</small>
                </div>
                {p.tracked.includes(entry.id) ? (
                  <Bookmark class="honey" fill="currentColor" />
                ) : isKnown(p, entry) ? (
                  <Check class="leaf" />
                ) : (
                  <ChevronRight />
                )}
              </button>
            ))}
          </div>
        ) : (
          <NoItems title="No matching entries">
            <Button
              onClick={() => {
                search('');
                choose('');
                show(0);
              }}
            >
              Clear filters
            </Button>
          </NoItems>
        )}
        <CollectionAwards p={p} />
      </Panel>
      {d ? (
        <CodexPreview key={d.id} entry={d} p={p} select={move} amount={options.length} />
      ) : (
        <div class="grow" />
      )}
    </Shell>
  );
}
