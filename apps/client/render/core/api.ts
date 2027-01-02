import type { Snapshot, Drop } from '../../../../packages/sim/types';
import type { Point } from '../../../../packages/content/layout';
import type { Appearance, Home, Decoration, GearFinish } from '../../../../packages/progression/index';
import type { RealmTarget, RealmView } from './realms';

/** Numeric IDs in content order. Extra hero and pet metadata is ignored by rendering. */
export interface DisplayHero {
  classId: number;
  appearance?: Partial<Appearance>;
  weapon?: number;
  element?: number;
  skin?: number;
  finish?: GearFinish;
  /** Decides how much sunlight surrounds the hero. */
  prestige?: number;
  pet?: { kind: number; stage?: number; rare?: boolean; accessory?: number; form?: number };
}
export interface Quality {
  /** Optional fixed combat detail. Low Effects always takes priority. */
  effectQuality?: 'auto' | import('./combat-budget').EffectQuality;
  /** Normalized local preferences. Undefined retains full intensity. */
  friendlyEffects?: number;
  particleDensity?: number;
  cameraShake?: number;
  screenFlash?: number;
  bloom?: number;
  /** Resolution relative to the CSS canvas. 1 uses the default pixel budget. */
  scale?: number;
  reducedMotion?: boolean;
  lowEffects?: boolean;
  /** Disable minor combat camera recoil. */
  steady?: boolean;
}
export interface Scout {
  /** Activities with their own floor plan share the same region index. */
  activity?: number;
  /** A negative index shows all the portals on the miniature. */
  gate: number;
  /** Preview only. Starting a mission always restores its opening state. */
  state: number;
  survival: boolean;
  /** Debrief overlays are derived from the completed stage, in mission metres. */
  report?: {
    seed: number;
    liftStep?: number;
    zoom: number;
    routes: boolean;
    hearts: boolean;
    /** One normalized byte per cell of the completed region's 16 × 16 grid. */
    heat?: Uint8Array;
    towers: Snapshot['towers'];
    coverage: number[];
  };
}
export interface Lens {
  /** Unobstructed menu area in canvas CSS pixels on compact screens. */
  preview?: { x: number; y: number; width: number; height: number };
  /** Radians. yaw 0 = +Z forward. Positive pitch looks up. */
  yaw?: number;
  /** Offset from the default pitch in menu views. */
  pitch?: number;
  /** Horizontal screen fraction for the subject (default .5, world .415). */
  center?: number;
}
export type InspectKind =
  | 'seal'
  | 'enemy'
  | 'boss'
  | 'pet'
  | 'weapon'
  | 'equipment'
  | 'defense'
  | 'armor'
  | 'rune'
  | 'hero'
  | 'decor'
  | 'map';
export interface TrailView {
  hideCrossroads?: true;
  home?: string;
  origin: Point & { riding?: number };
  destination?: Point;
  village?: import('../../../../packages/content/frontier/land').Site;
  plot?: true;
  circuit?: import('../../../../packages/content/frontier/circuits').Circuit;
  lights?: { site: string; lit: number };
  searched: Record<string, number>;
  rewards: string[];
}
export interface SitePreview {
  /** The core is already built. Draw only the proposed layout around it. */
  rebuilding?: true;
  selection?: { tool: 'repair' | 'demolish'; box?: import('../../../../packages/content/layout').Solid };
  core: Point;
  level: number;
  valid: boolean;
  item?: import('../../../../packages/content/frontier/rules').Design;
  staged: import('../../../../packages/content/frontier/rules').Design[];
}
export interface Ghost extends Point {
  /** Defense content ID */
  kind: number;
  yaw: number;
  valid: boolean;
  range: number;
  tier?: number;
  branch?: number;
  evolution?: number;
  element?: number;
  /** Attack arc in radians. Defaults to the defense catalog. */
  arc?: number;
  surface?: string;
}
export type View = Quality &
  Lens &
  (
    | { mode: 'title'; realm?: RealmView }
    | { mode: 'camp'; heroes: (DisplayHero | null)[]; selected?: number; realm?: RealmView }
    | { mode: 'hero'; hero: DisplayHero; celebrate?: boolean; closeup?: boolean }
    | {
        mode: 'inspect';
        kind: InspectKind;
        seal?: import('./seals').SealDisplay;
        id: number;
        hero?: DisplayHero;
        stage?: number;
        rare?: boolean;
        /** Companion form, for a mature pet. */
        form?: number;
        tier?: number;
        element?: number;
        variant?: number;
        /** Increment to replay a turntable action without resetting the camera. */
        replay?: number;
      }
    | { mode: 'world'; selected: number; scout?: Scout }
    | {
        mode: 'mission';
        /** The optional playout tick follows interpolated peers on this client only. */
        snapshot: Snapshot & { remoteTick?: number };
        me: string;
        /** Facility index of a live fortress conversation. */
        talkingTo?: number;
        /** Paused street conversation in this client's view of the square. */
        encounter?: import('../world/square').Encounter;
        /** 60..120 degrees vertical. Camera distance in meters. */
        fov?: number;
        distance?: number;
        shoulder?: 1 | 0 | -1;
        /** Transition smoothing 0..1. 0 snaps. */
        smoothing?: number;
        fixed?: boolean;
        /** Progress 0..1 of the opening sweep over the battlefield. Omit once the hero has control. */
        arrival?: number;
        aiming?: boolean;
        /** Track the rendered opponent from the offset shoulder camera. */
        focusEnemy?: number;
        overhead?: boolean;
        /** Uncovered portion of the tactical map, in canvas CSS coordinates. */
        mapFrame?: { x: number; y: number; width: number; height: number; labelPadding?: number };
        building?: boolean;
        site?: SitePreview;
        threat?: { owner: string; bearings: number[] };
        /** Camera-only subject when a defender falls. Never changes the controlled actor. */
        watching?: Point & { key: string; distance: number };
        caches?: Point[];
        trail?: TrailView;
        ghost?: Ghost;
        selectedTower?: string | number;
        showCoverage?: boolean;
        /** Supply as one-frame local fire pulse for immediate predicted muzzle flash and recoil. */
        firing?: boolean;
        /** The input commanding this shot. A confirmation never fires it twice. */
        fireSequence?: number;
        fireAlt?: boolean;
        fireCharge?: number;
        /** Predicted fire interval in simulation ticks, including haste. */
        fireInterval?: number;
        drops?: (Drop & {
          rarity?: number;
          slot?: number;
          weapon?: number;
          skin?: number;
          element?: number;
          targeted?: boolean;
        })[];
        /** This player's dropped core, while it lies on the ground. */
        coreDrop?: Point;
        home?: Home;
        decorPreview?: Decoration & { valid?: boolean };
        residents?: DisplayHero[];
        pets?: DisplayHero['pet'][];
      }
  );
/** World-space envelope shared by the floating mesh and its projected HUD marker. */
export const dropBounds = { radius: 0.55, hover: 0.591, focusScale: 1.16 } as const;
export interface Projection {
  /** CSS pixels from canvas top-left. depth is forward distance in meters. */
  x: number;
  y: number;
  depth: number;
  /** Projected CSS length at this depth, measured parallel to the image plane. */
  pixelsPerMeter: number;
  visible: boolean;
}
export interface AimHit extends Point {
  surface: 'ground' | 'wall' | 'ceiling';
}
export interface Renderer {
  readonly multisample: boolean;
  /** The last mission frame was held back while its terrain is built. */
  readonly loading: boolean;
  /** Update the camera at display refresh. Return true for a submitted frame. */
  frame(view: View): boolean;
  project(x: number, y: number, z: number): Projection;
  /** Screen positions of world map nodes in index order. */
  worldPins(): Projection[];
  /** Inspect a measured cell on the results table by screen point or grid index. */
  reportSpot(target: number | { x: number; y: number }): { cell: number; x: number; y: number } | undefined;
  /** Screen positions of camp slots in deck order. */
  campPins(): Projection[];
  /** Projected scenery targets, empty during a transition or outside the menu. */
  realmTargets(): readonly RealmTarget[];
  /** Omit coordinates for crosshair. */
  ray(x?: number, y?: number): { origin: Point; direction: Point };
  /** First structural surface intersection in the mission, or null if aiming at sky. */
  aim(x?: number, y?: number): AimHit | null;
  lineOfSight(from: Point, to: Point): boolean;
  /** Where wild flocks burst into the air since the last call. Presentation only. */
  flushed(): Point[];
  fireAim(): { yaw: number; pitch: number };
  stats(): {
    width: number;
    height: number;
    samples: number;
    mipLevels?: number;
    draws: number;
    lights?: number;
    gpuTiming?: boolean;
    gpuMs: number;
    combat?: import('./combat-budget').CombatStats;
    adapter: string;
    model: string;
    surface: string;
  };
  dispose(): void;
}
