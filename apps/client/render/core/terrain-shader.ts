import { indoorSiege } from '../../../../packages/content/indoor';
import type { View } from './api';

// These numbers are local surface styles. The GPU gets the same style for a
// mission and its scale model, regardless of weather, mood or room theme.
export const Paving = {
  ashlar: 0,
  moss: 1,
  quayside: 2,
  shale: 3,
  frost: 4,
  foundry: 5,
  limestone: 6,
  astrolabe: 7,
  basalt: 8,
  amethyst: 9,
} as const;
export type Paving = (typeof Paving)[keyof typeof Paving];
const styles = [
  Paving.ashlar,
  Paving.moss,
  Paving.quayside,
  Paving.shale,
  Paving.frost,
  Paving.foundry,
  Paving.limestone,
  Paving.astrolabe,
  Paving.basalt,
  Paving.amethyst,
] as const;
const interiors = [Paving.ashlar, Paving.moss, Paving.quayside, Paving.amethyst] as const;
export function pavingFor(view: View): Paving {
  const finish = (map: number, mode?: number) =>
    (mode === indoorSiege ? interiors : styles)[map] ?? Paving.ashlar;
  if (view.mode === 'mission') return finish(view.snapshot.map, view.snapshot.config.mode);
  if (view.mode === 'world' && view.scout !== undefined) return finish(view.selected, view.scout.activity);
  return Paving.ashlar;
}

export const terrainSource = /* wgsl */ `
const moss=${Paving.moss}u;
const quayside=${Paving.quayside}u;
const shale=${Paving.shale}u;
const frost=${Paving.frost}u;
const foundry=${Paving.foundry}u;
const limestone=${Paving.limestone}u;
const astrolabe=${Paving.astrolabe}u;
const basalt=${Paving.basalt}u;
const amethyst=${Paving.amethyst}u;
struct Paver {
  edge:f32,          // Signed distance to the joint in metres
  corner:vec2f,      // Distances from both adjacent sides
  slope:vec2f,       // Direction to the closest edge in the original plane
  pigment:f32,
}
fn stoneTint(cell:vec2f)->f32 {
  return fract(sin(dot(cell,vec2f(4.53,7.37)))*6443.);
}
// Raindrops form two short-lived, filtered rings on wet basalt. The outer
// ring fits in its cell so there are no clipped edges or neighbour probes.
fn rainRings(p:vec2f,t:f32,width:f32)->f32{
  let region=p*.69;
  let key=floor(region);
  let seed=stoneTint(key);
  let age=fract(t*.726+seed*3.281)*1.237;
  let center=vec2f(.28)+vec2f(seed,stoneTint(key.yx-3.74))*.44;
  let d=distance(fract(region),center)-.211*age;
  let k=min(abs(d),abs(d+.067));
  let blur=clamp(width*.35,.002,.071);
  let line=(1.-smoothstep(.003-blur,.011+blur,k))*min(1.,.017/blur);
  return line*smoothstep(0.,.144,age)*(1.-smoothstep(.314,1.,age));
}
fn surfaceTile(p:vec2f,style:u32,wall:bool,curb:bool,chip:f32)->Paver {
  var pitch=vec2f(.91,.635);
  var stagger=.5;
  var cut=.028;
  var uv=p;
  var basis=mat2x2f(1.,0.,0.,1.);
  if(wall){
    pitch=vec2f(1.158,.587);
  } else if(curb){
    pitch=vec2f(.548);
    stagger=0.;
  } else if(style==moss||style==shale){
    // Worn blocks have different widths on neighbouring courses.
    pitch=select(vec2f(.874,.78),vec2f(1.33,.719),style==shale);
    uv+=vec2f(chip,chip*.63)*.046;
    pitch.x*=.8+.51*stoneTint(vec2f(floor(uv.y/pitch.y),3.));
    cut=select(.107,.073,style==shale);
  } else if(style==quayside){
    // Two perpendicular bricks in each alternating basket-weave block.
    let block=floor(p/.866);
    let flip=fract(.5*(block.x+block.y))>.1;
    if(flip){basis=mat2x2f(0.,1.,1.,0.);}
    uv=basis*p;
    pitch=vec2f(.866,.433);
    stagger=0.;
  } else if(style==foundry||style==astrolabe){
    if(style==astrolabe){basis=mat2x2f(.707107,-.707107,.707107,.707107);}
    uv=basis*p;
    pitch=vec2f(select(1.511,1.562,style==astrolabe));
    stagger=0.;
    cut=.051;
  } else if(style==amethyst){
    // Find the closest of the two interlocking lattices of crystal columns.
    let unit=vec2f(1.114,1.9295046);
    let v=p/unit;
    let a=(fract(v+.5)-.5)*unit;
    let b=(fract(v)-.5)*unit;
    let q=select(a,b,dot(b,b)<dot(a,a));
    let diagonal=vec2f(.5,.8660254);
    let axis=select(vec2f(1.,0.),diagonal,dot(abs(q),diagonal)>abs(q.x));
    let edge=.557-dot(abs(q),axis);
    return Paver(edge,abs(q),axis*sign(q),stoneTint(round((p-q)*2./unit)));
  } else if(style==limestone){
    pitch=vec2f(1.26,.555);
    stagger=.333333;
    cut=.05;
  } else if(style==basalt){
    pitch=vec2f(.724,1.271);
  }
  let coords=uv/pitch;
  let key=coords+vec2f(floor(coords.y)*stagger,0.);
  let cell=fract(key);
  let margin=min(cell,1.-cell)*pitch;
  let edge=min(margin.x,margin.y);
  let corner=cut-length(max(vec2f(cut)-margin,vec2f(0.)));
  let seam=select(edge,corner,max(margin.x,margin.y)<cut);
  let slope=sign(cell-.5)*select(vec2f(0.,1.),vec2f(1.,0.),margin.x<margin.y);
  return Paver(seam,margin,slope*basis,stoneTint(floor(key)));
}
`;
