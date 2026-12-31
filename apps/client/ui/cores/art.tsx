import type { ComponentType } from 'preact';
import {
  Anchor,
  Angry,
  ArrowUpFromLine,
  BatteryCharging,
  Biohazard,
  Bomb,
  Circle,
  CloudFog,
  CloudHail,
  Copy,
  Crosshair,
  Droplet,
  Droplets,
  Fan,
  Flag,
  Flame,
  FlameKindling,
  FlaskRound,
  Focus,
  Footprints,
  Grab,
  Hammer,
  HeartHandshake,
  Hourglass,
  Lightbulb,
  Link,
  Lock,
  LockKeyhole,
  Magnet,
  Network,
  Orbit,
  ShieldCheck,
  ShieldPlus,
  Siren,
  Skull,
  Snowflake,
  Split,
  Sun,
  Sword,
  Swords,
  Telescope,
  Tornado,
  TrendingUp,
  Undo2,
  Users,
  Waves,
  Wind,
  Wrench,
  Zap,
} from 'lucide-preact';
import { TwistId, twists } from '../../../../packages/content';
import type { CatalogTable } from '../../../../packages/content/ids';
import { isPerfect, type Core } from '../../../../packages/progression';
import { Art } from '../common';

const glyphs: CatalogTable<typeof TwistId, ComponentType<{ size?: number }>> = {
  [TwistId.LastStand]: ShieldPlus,
  [TwistId.BatteringWall]: Hammer,
  [TwistId.BarbedHooks]: Grab,
  [TwistId.SpringSpikes]: ArrowUpFromLine,
  [TwistId.ClusterShell]: Bomb,
  [TwistId.RollingBall]: Circle,
  [TwistId.MendingColors]: HeartHandshake,
  [TwistId.DreadBanner]: Flag,
  [TwistId.BrittleIce]: Snowflake,
  [TwistId.LingeringFrost]: Hourglass,
  [TwistId.Overload]: Zap,
  [TwistId.Capacitor]: BatteryCharging,
  [TwistId.FocusLens]: Focus,
  [TwistId.SplitPrism]: Split,
  [TwistId.CrushingCore]: Orbit,
  [TwistId.Undertow]: Waves,
  [TwistId.Spotter]: Crosshair,
  [TwistId.SuppressingFire]: Wind,
  [TwistId.RepairDrones]: Wrench,
  [TwistId.Swarm]: Fan,
  [TwistId.ScorchedEarth]: FlameKindling,
  [TwistId.TwinLoad]: Copy,
  [TwistId.EmergencyCrew]: Siren,
  [TwistId.FieldPlating]: ShieldCheck,
  [TwistId.Harpoon]: Anchor,
  [TwistId.LongShot]: Telescope,
  [TwistId.BearTrap]: Lock,
  [TwistId.SkyNet]: Network,
  [TwistId.FallingStones]: CloudHail,
  [TwistId.TarDrip]: Droplet,
  [TwistId.Grudge]: Angry,
  [TwistId.FlashPowder]: Sun,
  [TwistId.GraveFeast]: Skull,
  [TwistId.ScythingGuard]: Swords,
  [TwistId.SoulJar]: FlaskRound,
  [TwistId.BindingLight]: Lightbulb,
  [TwistId.BacklineAmbush]: Undo2,
  [TwistId.GraveProcession]: Users,
  [TwistId.Whirlwind]: Tornado,
  [TwistId.ThrownBlades]: Sword,
  [TwistId.CreepingMiasma]: CloudFog,
  [TwistId.Contagion]: Biohazard,
  [TwistId.Afterburn]: Footprints,
  [TwistId.BlueFlame]: Flame,
  [TwistId.Dissolve]: TrendingUp,
  [TwistId.Geyser]: Droplets,
  [TwistId.Implosion]: Magnet,
  [TwistId.DaisyChain]: Link,
};
/** Mark of a twist on its own. */
export function TwistGlyph({ id }: { id: number }) {
  const Glyph = glyphs[id as TwistId];
  return <Glyph />;
}
/** Light of each core grade, shared by the cards and the fight HUD. */
export const gradeTint = ['#ffc98a', '#ff9a4d', '#ff6a6f', '#c58bff', '#7df0ff'];
/** A core as a cut stone in the color of its grade. The defense shows behind it, and the mark of the
 * twist stays hidden until the core is opened. */
export function CoreArt({ core }: { core: Pick<Core, 'twist' | 'grade' | 'rolls'> }) {
  return (
    <span
      class={'coreArt' + (isPerfect(core) ? ' perfect' : '')}
      style={{ '--grade': gradeTint[core.grade - 1] }}
    >
      <Art sheet="defenses" n={twists[core.twist].defense} />
      <span class="coreGem">{core.rolls ? <TwistGlyph id={core.twist} /> : <LockKeyhole />}</span>
    </span>
  );
}
