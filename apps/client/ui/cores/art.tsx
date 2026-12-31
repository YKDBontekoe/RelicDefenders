import type { ComponentType } from 'preact';
import {
  Anchor,
  Angry,
  ArrowUpFromLine,
  BatteryCharging,
  Biohazard,
  Bird,
  Bomb,
  Circle,
  CloudFog,
  CloudHail,
  Cog,
  Copy,
  DoorOpen,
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
  Gem,
  Grab,
  Hammer,
  Heart,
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
  ShieldHalf,
  ShieldPlus,
  Siren,
  Skull,
  Snowflake,
  Split,
  Sprout,
  Star,
  Sun,
  Sword,
  Swords,
  Telescope,
  ThermometerSnowflake,
  Tornado,
  TrendingUp,
  Undo2,
  Unlink2,
  Users,
  Waves,
  Wind,
  Wrench,
  Zap,
} from 'lucide-preact';
import { TwistId, isUnique, twists } from '../../../../packages/content';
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
  [TwistId.MarshalsOath]: ShieldHalf,
  [TwistId.RegentsGarden]: Sprout,
  [TwistId.BreakerWheel]: Cog,
  [TwistId.MawsTeeth]: Gem,
  [TwistId.MatronsWinter]: ThermometerSnowflake,
  [TwistId.ColossusHeart]: Heart,
  [TwistId.RocsBrood]: Bird,
  [TwistId.LastStar]: Star,
  [TwistId.SovereignsChain]: Unlink2,
  [TwistId.ArchitectsDoor]: DoorOpen,
};
/** Mark of a twist on its own. */
export function TwistGlyph({ id }: { id: number }) {
  const Glyph = glyphs[id as TwistId];
  return <Glyph />;
}
/** Light of each core grade, shared by the cards and the fight HUD. */
export const gradeTint = ['#ffc98a', '#ff9a4d', '#ff6a6f', '#c58bff', '#7df0ff'];
/** Light of a named core. No grade shares it. */
const uniqueTint = '#ff7ad1';
/** Color a core is shown in. */
export const coreTint = (core: Pick<Core, 'twist' | 'grade'>) =>
  isUnique(core.twist) ? uniqueTint : gradeTint[core.grade - 1];
/** A core as a cut stone in the color of its grade. The defense shows behind it, and the mark of the
 * twist stays hidden until the core is opened. A named core never hides what it is. */
export function CoreArt({ core }: { core: Pick<Core, 'twist' | 'grade' | 'rolls'> }) {
  return (
    <span
      class={'coreArt' + (isPerfect(core) ? ' perfect' : '') + (isUnique(core.twist) ? ' unique' : '')}
      style={{ '--grade': coreTint(core) }}
    >
      <Art sheet="defenses" n={twists[core.twist].defense} />
      <span class="coreGem">
        {core.rolls || isUnique(core.twist) ? <TwistGlyph id={core.twist} /> : <LockKeyhole />}
      </span>
    </span>
  );
}
