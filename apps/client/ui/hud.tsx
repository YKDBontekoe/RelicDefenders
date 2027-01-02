import { snap, localPlayer, mapView, pocket, wheelOpen } from '../store';
import { building } from '../play/controls';
import { isExploring, entranceBoss, Entrance, MainHud } from './hud/context';
import { settings } from '../settings';
import { visit } from '../play/visits';
import { VisitFade, Conversation } from './residents';
import { Interaction, Chat, Evolution } from './hud/interaction';
import { BoonDraft } from './hud/boons';
import { RouteMap } from './hud/journey';
import { Roadside } from './hud/roadside';
import { CommandWheel } from './hud/menus';
import { AscentBanner } from './hud/ascent';
import { LevelUpBanner } from './hud/levelUp';
import { MissionOpening } from './hud/opening';
import { opening } from '../play/opening';
import { FrontierHud } from './frontier';
import './hud.css';

export { Proposal, Pause } from './hud/menus';
export function Hud() {
  const s = snap.value,
    p = localPlayer(s);
  if (!s || !p) return null;
  const hq = s.phase === 'fortress',
    b = building.value,
    map = mapView.value;
  const exploring = isExploring(s, p);
  const opts = settings.value,
    info = pocket.value;
  const miniLeft = opts.minimapLeft && !map;
  const boss = entranceBoss(s, p);
  if (boss) return <Entrance id={boss.boss} />;
  if (opening.value) return <MissionOpening />;
  if (visit.value) return <VisitFade />;
  if (hq && info?.talkingTo != null) return <Conversation key={info.talkingTo} index={info.talkingTo} />;
  return (
    <div
      class={
        'hud ' +
        (map ? 'tactical ' : '') +
        (exploring ? 'exploring ' : '') +
        (b ? 'placement ' : '') +
        (miniLeft ? 'flip' : '')
      }
    >
      {s.frontier ? <FrontierHud s={s} p={p} /> : <MainHud s={s} p={p} exploring={exploring} />}
      <Interaction s={s} p={p} exploring={exploring} />
      <Chat />
      <AscentBanner />
      {!map && <LevelUpBanner />}
      <Evolution />
      <BoonDraft />
      <RouteMap />
      <Roadside />
      {wheelOpen.value && <CommandWheel player={p} match={s} />}
    </div>
  );
}
