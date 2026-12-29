import { useWorldSetup } from './world/setup';
import { Header, Button, Panel, Tabs } from './common';
import { go } from '../store';
import { Users } from 'lucide-preact';
import { Preview } from './preview';
import { MissionSelector, ActivityRail } from './world/activities';
import { MapControls, MapFacts } from './world/scout';
import { MissionBrief, Modifiers, WaveOutlook } from './world/briefing';
import { Loot, PartyOptions } from './world/rewards';
import { Launch } from './world/launch';
import { Pins } from './camp';
import './world.css';

export function World() {
  const model = useWorldSetup();
  const { scouting, choosing, tab, setTab, d, map, gates, trace, selectedGate, sites, choose, status } =
    model;
  return (
    <main class={'shell worldPage' + (scouting ? ' scouting' : '')}>
      <Header title="World map">
        <Button accent="bare" onClick={() => go('party')}>
          <Users />
          Find party
        </Button>
      </Header>
      <div class="stage galleryStage" data-choosing={choosing}>
        {!scouting && <Preview />}
        <MissionSelector model={model} />
        <ActivityRail model={model} />
        <MapControls model={model} />
        <Panel class="details">
          <MapFacts model={model} />
          <Tabs
            tabs={[
              'Mission',
              'Modifiers' + (d.modifiers.length ? ' (' + d.modifiers.length + ')' : ''),
              'Loot',
              'Party',
            ]}
            value={tab}
            onChange={setTab}
          />
          <div class="scroll stack grow missionCopy" key={map + '-' + d.mode + '-' + tab}>
            {tab === 0 ? (
              <MissionBrief model={model} />
            ) : tab === 1 ? (
              <Modifiers model={model} />
            ) : tab === 2 ? (
              <Loot model={model} />
            ) : (
              <PartyOptions model={model} />
            )}
          </div>
          <WaveOutlook model={model} />
          <Launch model={model} />
        </Panel>
        {gates ? (
          <Pins
            kind="world"
            count={gates.length}
            names={gates}
            click={(i) => trace(i === selectedGate ? -1 : i)}
            select={selectedGate}
          />
        ) : (
          <Pins
            kind="world"
            count={sites.length}
            names={sites.map((m) => m.name)}
            click={choose}
            select={map}
            status={status}
          />
        )}
      </div>
    </main>
  );
}
