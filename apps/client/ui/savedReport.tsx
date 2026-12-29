import { useEffect, useState } from 'preact/hooks';
import type { ComponentType } from 'preact';
import type { Profile, RecordEntry } from '../../../packages/progression';
import { request } from '../store';
import { Button, Panel } from './common';

interface Props {
  profile: Profile;
  entry: RecordEntry;
  details: ComponentType<{ entry: RecordEntry }>;
}

/** Key by viewer, realm and run. A late response cannot replace a different selection. */
export function SavedReport({ profile, entry, details: Details }: Props) {
  const [report, setReport] = useState<RecordEntry>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const current = profile.records[0]?.runId === entry.runId;
  const { realm } = profile;
  const { runId } = entry;
  useEffect(() => {
    if (current) return;
    let active = true;
    const query = new URLSearchParams({ realm, run: runId });
    void request<RecordEntry>('report?' + query.toString()).then(
      (result) => {
        if (!active) return;
        if (result?.runId === runId && Array.isArray(result.stats?.timeline)) setReport(result);
        else setFailed(true);
      },
      () => {
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [current, realm, runId, attempt]);
  if (current || report) return <Details entry={report ?? entry} />;
  return (
    <Panel class="rdRecordDetails grow">
      <p role="status">{failed ? 'Could not load this report.' : 'Loading report…'}</p>
      {failed && (
        <Button
          onClick={() => {
            setFailed(false);
            retry(attempt + 1);
          }}
        >
          Try again
        </Button>
      )}
    </Panel>
  );
}
