/** Surface of the Open World. The mesh contains kilometre-local positions.
 * The two brush matrices complete an integer number of turns in 1,000 m,
 * and the smaller angular marks repeat their cell keys at the same seam. */
export const fieldSource = /* wgsl */ `
struct FieldPaint {
  color:vec3f,
  slope:vec2f,
  spec:f32,
}

// Scatter the centres inside each cell. The same stone receives the same
// outline and bevel in every view, including on the negative side of town.
fn fieldDice(tile:vec2f)->vec4f {
  let k=vec2u((vec2i(floor(tile))+vec2i(32000))%vec2i(1000));
  var s=k.x*0xc2b2ae35u+k.y*0x27d4eb2du+0x9e3779b9u;
  s=(s^(s>>16u))*0x7feb352du;
  s=(s^(s>>15u))*0x846ca68bu;
  s=s^(s>>16u);
  return vec4f((vec4u(s)>>vec4u(0,8,16,24))&vec4u(255u))/255.;
}

// Stone chips, fallen leaves and short grass strokes all have an angular
// outline. Shift the lower face under the lit one to give them thickness.
// The return channels are contact shade, the upper facet and a light lip.
fn fieldDab(tile:vec2f,pixel:f32,growth:f32,density:f32)->vec3f {
  let pick=fieldDice(tile);
  let size=.104+.171*pick.z;
  let local=fract(tile)-.5-(pick.xy-.5)*(.76-1.6*size);
  let spin=normalize(vec2f(.36,pick.w*1.65-.825));
  let dir=vec2f(-spin.y,spin.x);
  let narrow=1.23+growth*2.35+pick.x*.66;
  let p=vec2f(dot(local,spin),dot(local,dir)*narrow);
  let edges=abs(p);
  let cut=max(max(edges.x,edges.y),.69*(edges.x+edges.y)+.14*p.x);
  let span=clamp(pixel*(.52+.19*narrow),.012,.11);
  let body=1.-smoothstep(size-span,size+span,cut);
  let top=1.-smoothstep(size*.72-span,size*.72+span,cut);
  let weight=smoothstep(.72,1.08,density+pick.w)*(1.-smoothstep(.056,.263,pixel));
  let light=smoothstep(-.075,.066,local.y-.38*local.x);
  return vec3f(body,top,(body-top)*light)*weight;
}

fn fieldPaint(m:Mapping,pigment:vec3f,road:f32,grain:vec4f,strokes:vec4f)->FieldPaint {
  let pixel=max(length(m.dx),length(m.dy));
  let distant=smoothstep(.061,.32,pixel);
  let hue=pigment*pigment;
  let frostCover=smoothstep(.037,.166,pigment.b-pigment.r)*smoothstep(.33,.56,pigment.g);
  let warm=smoothstep(.05,.185,pigment.r-pigment.g)*(1.-smoothstep(.27,.44,pigment.g));
  let leaf=smoothstep(.012,.126,pigment.g-max(pigment.r,pigment.b*.94));
  let tone=.48*grain.r+.32*grain.g+.20*strokes.r;
  let broad=hue*(.72+.57*tone);
  if(distant>=1.){return FieldPaint(broad,vec2f(0.),.04);}

  // Two directions of strokes. Warping the pigment with larger brush
  // samples breaks up streaks while preserving stable mip selection.
  let across=mat2x2f(.375,.125,-.125,.375);
  let down=mat2x2f(.625,-.875,.875,.625);
  let broken=mask(Mapping(across*m.p,across*m.dx,across*m.dy),vec2f(1.),.062*grain.rg);
  let dry=mask(Mapping(down*m.p,down*m.dx,down*m.dy),vec2f(1.),.028*strokes.gr);
  let clumps=smoothstep(.359,.652,.48*strokes.g+.36*broken.r+.16*grain.g);
  let grainy=.43*(broken.g-.5)+.28*(dry.g-.5)+.21*(strokes.b-.5)+.08*(dry.a-.5);
  let packed=smoothstep(.13,.84,road+.94*grainy+.21*(clumps-.5));
  let grass=leaf*(1.-packed);
  let ash=warm*(1.-packed);
  let moss=mix(vec3f(.59,.755,.91),vec3f(1.32,1.214,.75),clumps);
  let ochre=mix(vec3f(.81,.8,.849),vec3f(1.17,1.111,1.041),clumps);
  var color=broad*mix(ochre,moss,grass);
  let strand=smoothstep(.54,.823,broken.a)*smoothstep(.46,.678,dry.r);
  color*=1.+grainy*(1.71+ash*.52)+grass*(.429*strand-.071);
  color+=vec3f(.076,.056,.008)*strand*grass;

  // Frost has soft blue hollows, hard wind-polished edges and sparse
  // glints. Borrow the ice colour from the bank instead of whitening it.
  let drift=smoothstep(.368,.62,grain.r*.55+strokes.g*.45+.36*grainy);
  let crust=(1.-drift)*smoothstep(.36,.74,broken.r+.23*dry.a);
  let frostTint=mix(vec3f(.658,.82,1.),vec3f(1.23,1.18,1.091),drift);
  color=mix(color,broad*frostTint*(1.+grainy*.86),frostCover);
  color+=vec3f(.225)*frostCover*smoothstep(.88,.982,broken.b);

  // Large fragments collect in small banks. Finer chips cross them on a
  // different bearing so the player never sees a single scatter lattice.
  let bank=.18+.49*(1.-clumps)+.21*grass+.16*ash;
  let coarse=fieldDab(mat2x2f(2.,1.,-1.,2.)*m.p,pixel*2.236,grass,bank);
  let fine=fieldDab(mat2x2f(4.,-3.,3.,4.)*m.p+.362,pixel*5.,grass,.28+.69*bank);
  let mark=(coarse+.75*fine)*(1.-.52*frostCover);
  let edge=mix(vec3f(.29,.243,.189),vec3f(.183,.247,.037),grass);
  color*=1.-min(.81,mark.x*.486);
  color+=(.51*hue+edge*.54)*mark.y+edge*mark.z;
  let lean=vec2f(grainy+.079*mark.y,broken.g*.4+dry.g*.315-.3575-.12*mark.x);
  let shine=.033+frostCover*(.037+.21*crust);
  return FieldPaint(mix(color,broad,distant),lean*(.34*(1.-distant)),mix(shine,.04,distant));
}
`;
