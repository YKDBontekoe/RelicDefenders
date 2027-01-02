import { seenDiscoveries, markDiscovery } from '../preferences';
import { me, codexTarget, orbit, go } from '../store';
import { useState } from 'preact/hooks';
import { type Category, groups, icons, JournalIcon } from './journal/entries';
import { matchingEntries, secret } from './journal/filter';
import { codex, collectionPercent, type Discovery } from '../../../packages/progression';
import { Shell, Button, Panel, Tabs } from './common';
import { Trophy, Bookmark, LayoutGrid } from 'lucide-preact';
import { SearchFilter, NoItems } from './buildsCommon';
import { CollectionAwards } from './journal/actions';
import { CodexPreview } from './journal/preview';
import './builds.css';
import './journal.css';
import './openScreen.css';

export { Challenges } from './journal/challenges';
function Tile({
  entry,
  name,
  known,
  fresh,
  tracked,
  selected,
  pick,
}: {
  entry: Discovery;
  name: string;
  known: boolean;
  fresh: boolean;
  tracked: boolean;
  selected: boolean;
  pick: (entry: Discovery) => void;
}) {
  return (
    <button
      type="button"
      class={'buildItem codexTile' + (known ? '' : ' unknown')}
      aria-pressed={selected}
      aria-description={known ? 'Discovered' : 'Undiscovered'}
      data-open-pane="1"
      onClick={() => pick(entry)}
    >
      <JournalIcon entry={entry} hidden={!known} />
      <span>{name}</span>
      {fresh && <strong class="newDiscovery">NEW</strong>}
      {tracked && <Bookmark class="tileMark" fill="currentColor" aria-label="Tracked" />}
    </button>
  );
}
export function Codex() {
  const p = me();
  const [seen, setSeen] = useState(() => seenDiscoveries(p));
  const [term, search] = useState(''),
    [category, choose] = useState<Category | ''>(''),
    [tab, show] = useState(0);
  const options = matchingEntries(p, term, category, tab);
  const d = options.find((v) => v.id === codexTarget.value) ?? options[0];
  const score = collectionPercent(p);
  const known = new Set(p.collection ?? p.discovered);
  const unread = codex.filter((entry) => known.has(entry.id) && !seen.has(entry.id)).length;
  const pick = (entry: Discovery) => {
    if (known.has(entry.id) && !seen.has(entry.id)) setSeen(markDiscovery(p, entry.id));
    codexTarget.value = entry.id;
    orbit.yaw = orbit.pitch = 0;
  };
  const move = (step: number) => pick(options[(options.indexOf(d) + options.length + step) % options.length]);
  return (
    <Shell
      title="Codex"
      panes={d ? ['Collection', 'Details'] : ['Collection']}
      gallery={!!d}
      class={'buildScreen journal openScreen ' + (!d ? 'dark' : '')}
      tools={
        <Button accent="bare" onClick={() => go('challenges')}>
          <Trophy />
          Challenges
        </Button>
      }
    >
      <Panel class="buildRail">
        <div class="openScore">
          <strong class="engraved">
            {score}
            <span>%</span>
          </strong>
          <div>
            <b>
              {known.size} / {codex.length} discovered
            </b>
            <small>
              {unread > 0 ? <span class="honey">{unread} new</span> : 'Shared by every hero on your account'}
            </small>
          </div>
        </div>
        <CollectionAwards score={score} />
        <div class="codexGroups" role="group" aria-label="Codex category">
          {(['', ...groups] as const).map((key) => {
            const Icon = key ? icons[key] : LayoutGrid;
            const label = (key || 'All categories') + ' · ' + (key ? collectionPercent(p, key) : score) + '%';
            return (
              <button
                type="button"
                key={key}
                title={label}
                aria-label={label}
                aria-pressed={category === key}
                onClick={() => choose(key)}
              >
                <Icon />
              </button>
            );
          })}
        </div>
        <SearchFilter value={term} change={search} label="Search names, sources or maps" />
        <Tabs value={tab} onChange={show} tabs={['All', 'Missing', 'Tracked ' + p.tracked.length, 'Known']} />
        {options.length ? (
          <div class="scroll grow" key={term + category + tab}>
            {groups.map((key) => {
              const entries = options.filter((entry) => entry.category === key);
              return (
                entries.length > 0 && (
                  <section class="codexShelf" key={key}>
                    <h3>
                      {key} <small>{collectionPercent(p, key)}%</small>
                    </h3>
                    <div class="codexTiles">
                      {entries.map((entry) => (
                        <Tile
                          key={entry.id}
                          entry={entry}
                          name={secret(p, entry) ? 'Hidden achievement' : entry.name}
                          known={known.has(entry.id)}
                          fresh={known.has(entry.id) && !seen.has(entry.id)}
                          tracked={p.tracked.includes(entry.id)}
                          selected={entry === d}
                          pick={pick}
                        />
                      ))}
                    </div>
                  </section>
                )
              );
            })}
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
      </Panel>
      {d ? (
        <CodexPreview key={d.id} entry={d} p={p} select={move} amount={options.length} />
      ) : (
        <div class="grow" />
      )}
    </Shell>
  );
}
