import { storageWarning } from '../builds/filter';
import { difficulties, maps, difficultyName } from '../../../../packages/content';
import { type WorldSetup, patch } from './setup';
import { LockKeyhole, Castle, ChevronLeft, ChevronRight, ArrowRight } from 'lucide-preact';
import { Button, IconButton } from '../common';
import { headquarters, join } from '../../net';
import { rememberMission } from '../../preferences';
import { overflowLock } from '../../../../packages/progression';
import { go, party, planMission, storageFilter } from '../../store';
import { ModeId } from '../../../../packages/content/ids';

const levels = difficulties.map((x) => x.name);
export function Launch({ model }: { model: WorldSetup }) {
  const { locked, campaign, chapter, d, limit, mode, map } = model;
  const full = overflowLock(model.p, d.mode);
  if (full)
    return (
      <>
        <small class="warn">{full}</small>
        <Button
          accent="gold"
          onClick={() => {
            storageFilter.value = 4;
            go('inventory');
          }}
        >
          Clear out gear
        </Button>
      </>
    );
  const warning = d.mode === ModeId.Headquarters ? '' : storageWarning(model.p);
  const preview = !party.value;
  return (
    <>
      {warning && (
        <small class="warn" role="status">
          {warning}
        </small>
      )}
      {locked ? (
        <>
          <div class="level lockState" title={locked} aria-live="polite">
            <LockKeyhole />
            <span>{locked}</span>
            <b>Locked</b>
          </div>
          <Button accent="gold" class="cta" onClick={campaign} title={'Campaign · ' + maps[chapter].name}>
            <Castle />
            Go to Campaign
          </Button>
        </>
      ) : (
        <>
          <div class="row between level">
            <IconButton
              title="Lower difficulty"
              disabled={d.difficulty === 0}
              onClick={() => patch({ difficulty: d.difficulty - 1 })}
            >
              <ChevronLeft />
            </IconButton>
            <select
              aria-label="Difficulty"
              value={d.difficulty}
              onChange={(e) => patch({ difficulty: +e.currentTarget.value })}
            >
              {levels.map((s, i) => (
                <option value={i}>{i === 6 ? 'Rift 1' : s}</option>
              ))}
              {d.difficulty > 6 && <option value={d.difficulty}>{difficultyName(d.difficulty)}</option>}
            </select>
            {d.difficulty >= 6 && (
              <input
                type="number"
                aria-label="Rift level"
                min={1}
                max={10000}
                value={d.difficulty - 5}
                onChange={(e) =>
                  patch({ difficulty: Math.max(1, Math.min(10000, +e.currentTarget.value)) + 5 })
                }
              />
            )}
            <IconButton
              title="Raise difficulty"
              disabled={d.difficulty >= 10005}
              onClick={() => patch({ difficulty: d.difficulty + 1 })}
            >
              <ChevronRight />
            </IconButton>
          </div>
          <Button
            class="cta"
            accent="gold"
            disabled={limit > mode.max}
            title={preview ? 'Open the World map in Headquarters to start this mission' : undefined}
            onClick={() => {
              if (preview) {
                planMission({ ...d, map });
                void headquarters();
                return;
              }
              rememberMission(model.p, { ...d, map });
              void join(undefined, undefined, { ...d, map });
            }}
          >
            {preview
              ? 'Enter Headquarters'
              : limit > 1
                ? 'Propose mission'
                : d.mode === ModeId.Raid
                  ? 'Open raid lobby'
                  : 'Start mission'}
            <ArrowRight />
          </Button>
        </>
      )}
    </>
  );
}
