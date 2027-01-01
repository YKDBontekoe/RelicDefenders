import { FIELD_LEVELS, Mat } from './sculpt';
import { fieldSource } from './field-shader';
import { densitySource } from './density-shader';
import { Paving, terrainSource } from './terrain-shader';

/**
 * Babylon Lite RenderDraw programs. All mesh surfaces, cloth, and silhouettes
 * use the same positions in the shadow and colour passes. HDR alpha carries
 * view depth, kept untouched by additive particles and translucent overlays.
 */
const globals = /* wgsl */ `
struct Light {
  position: vec4f,
  energy: vec4f,
}
struct Field {
  origin: vec4f,
  sector: vec4f,
  color: vec4f,
}
struct Uniforms {
  camera: mat4x4f,
  eye: vec4f,
  right: vec4f,
  up: vec4f,
  fwd: vec4f,
  sun: vec4f,
  shadow: vec4f,
  tangent: vec4f,
  binormal: vec4f,
  ambient: vec4f,
  sunlight: vec4f,
  horizon: vec4f,
  zenith: vec4f,
  mist: vec4f,
  lights: array<Light, 8>,
  presentation: vec4f,
  fieldCount: vec4f,
  fields: array<Field, 16>,
  passage: vec4f,
  sightCount: vec4f,
  sightlines: array<vec4f, 8>,
  report: vec4f,
  kills: array<vec4u, 16>,
}
@group(0) @binding(0) var<uniform> u: Uniforms;
fn shadowPosition(p:vec3f) -> vec3f {
  let d=p-u.shadow.xyz;
  return vec3f(dot(d,u.tangent.xyz)*u.shadow.w, dot(d,u.binormal.xyz)*u.shadow.w, dot(d,u.sun.xyz)*u.tangent.w+0.5);
}
fn roundSun(ray:vec3f)->f32{
 let facing=dot(u.sun.xyz,u.fwd.xyz);
 if(facing<.2){return 0.;}
 let delta=ray/max(.001,dot(ray,u.fwd.xyz))-u.sun.xyz/facing;
 return max(0.,1.-.5*dot(delta,delta)*facing*facing);
}
`;
const mesh = /* wgsl */ `
struct Bone { x:vec4f, y:vec4f, z:vec4f, tint:vec4f }
@group(0) @binding(1) var<storage, read> bones:array<Bone>;
@group(0) @binding(2) var<storage, read> pages:array<vec2u>;
struct Vertex {
  @location(0) p:vec3f,
  @location(1) n:vec3f,
  @location(2) surface:vec4f,
  @location(3) joint:f32,
  @builtin(instance_index) index:u32
}
fn pose(v:Vertex) -> Bone {
  let page=pages[v.index>>16u];
  return bones[page.x + page.y*(v.index & 65535u) + u32(v.joint)];
}
fn deform(v:Vertex,m:Bone) -> vec3f {
  let p=vec4f(v.p,1.);
  var w=vec3f(dot(p,m.x),dot(p,m.y),dot(p,m.z));
  let t=u.eye.w;
  let kind=u32(round(v.surface.w*255.)) & 127u;
  if(kind==39u){
    let loose=1.-smoothstep(.936,2.411,p.y);
    let gust=sin(t*2.114+p.x*4.178+p.y*2.737)*.092+.021*sin(w.y*7.7-t*1.46);
    w+=vec3f(m.x.z,m.y.z,m.z.z)*loose*gust;
    w.y+=loose*.041*sin(t*3.114+p.y*1.635);
  }
  if(kind==38u){
    let loose=1.-smoothstep(3.21,3.617,p.y);
    let gust=sin(t*3.61+w.x*1.713+w.z*.871)*.061+.027*sin(w.y*7.7-t*1.46);
    w+=vec3f(m.x.z,m.y.z,m.z.z)*loose*gust;
    w.y+=loose*abs(gust)*.153;
  }
  if(kind==37u){
    let loose=smoothstep(.058,.339,-p.y);
    let lateral=vec3f(m.x.x,m.y.x,m.z.x);
    let normal=vec3f(m.x.z,m.y.z,m.z.z);
    let phase=t*2.7+p.y*6.71+p.x*4.34;
    w+=loose*(lateral*(.008*sin(phase)+.005*cos(phase*1.76))+normal*.004*sin(phase*1.51));
  }
  if(kind==35u || kind==36u){
    let tail=kind==36u;
    let weight=select(smoothstep(-.02,1.31,-p.y),smoothstep(.162,.896,-p.z),tail);
    let phase=select(p.y*4.+p.x*1.72,p.z*5.87,tail)+t*2.526;
    let amount=select(.044,.144,tail)*weight;
    let normal=vec3f(m.x.z,m.y.z,m.z.z);
    let lateral=vec3f(m.x.x,m.y.x,m.z.x);
    w+=lateral*(sin(phase)+.42*cos(phase*1.751))*amount;
    w+=normal*sin(phase*1.32+.41)*amount*.51;
    w.y+=cos(phase*1.227)*select(.012,.065,tail)*weight;
  }
  if(kind==14u || kind==7u || kind==26u){
    let wave=sin(w.x*2.5+t*2.+w.z*1.7)+0.4*sin(5.*t+w.y*7.5-w.x*2.);
    var force=select(0.028,0.036,kind==26u);
    if(kind==14u){force=0.052*clamp(1.0-v.p.y,0.,1.);}
    force*=1.+2.4*u.sightCount.w;
    w+=vec3f(.7,.16,1.)*wave*force;
  }
  if(kind==31u){
    w.y+=.007*sin(w.x*2.7+t*1.76+w.z*1.21)+.006*cos(w.z*3.1+w.x*.87-t*1.5);
  }
  if(kind==32u || kind==48u){
    let k=clamp(v.p.y,0.,1.);
    let wave=3.12*w.x+4.71*w.z-t*7.+k*8.;
    let tongues=.057*sin(wave)+.038*sin(wave*1.637+v.p.x*6.+t*.917);
    w+=vec3f(tongues,.042*cos(wave),.037*sin(wave*.817+v.p.z*4.))*k;
  }
  if(kind==17u){
    let k=clamp(v.p.y,0.,1.);
    w+=vec3f(sin(t*4.8+w.z*7.),.56*sin(t*7.+w.x),cos(t*3.2+w.x))*k*.085;
  }
  return w;
}
`;
const fullscreen = /* wgsl */ `
struct Full { @builtin(position) position:vec4f, @location(0) uv:vec2f, }
@vertex fn vertexMain(@builtin(vertex_index) i:u32) -> Full {
  let xy=vec2f(f32((i<<1u)&2u),f32(i&2u));
  return Full(vec4f(xy*2.-1.,0.,1.),vec2f(xy.x,1.-xy.y));
}
`;
export const shadowSource =
  globals +
  mesh +
  /* wgsl */ `
@vertex fn vertexMain(v:Vertex) -> @builtin(position) vec4f {
  let bone=pose(v);
  // Rippling water receives shadows from the banks and actors. Writing it
  // into the sun depth pass also projects its own moving grid back onto it.
  let channel=(u32(round(v.surface.w*255.)) & 127u)==31u;
  if(bone.tint.a < -.548 || bone.tint.a>1.9 || channel){return vec4f(0.,0.,-1.,1.);}
  return vec4f(shadowPosition(deform(v,bone)),1.);
}
@fragment fn fragmentMain() {}
`;
// Bind-space garment, hair, skin and metal shading.
const wearables = /* wgsl */ `
  if(id==1u||id==14u||id==46u){
    let weave=mask(swapAxes(mapping),vec2f(.37,.2)*select(1.,11.,actorSurface),vec2f(0.));
    c*=1.+textureFade*((strokes.w*weave.w-.25)*.37+rough*.25);
    c*=.93+grain.r*.13;
    spec=.037;
  } else if(id==50u){
    // Oiled hide. Unlike fabric, worn ridges pick up a broad satin
    // highlight. Reuse the two bind-space samples as the sleeve bends.
    let nap=smoothstep(.35,.68,strokes.b*.58+grain.r*.42);
    c*=.93+grain.r*.14+textureFade*(rough*.3+.08*(nap-.5));
    spec=.106+nap*.094;
    glossy=26.+nap*16.;
    n=normalize(n+vec3f(rough,strokes.g-.5,grain.b-.5)*textureFade*.055);
  } else if(id==12u||id==52u){
    // Split the broad painted locks with fine fibres. Keep the specular
    // band attached to the surface as the head or a flight feather turns.
    let hair=mask(swapAxes(mapping),vec2f(.68,2.3),vec2f(.12*grain.x,.035*grain.g));
    let thread=(hair.w-.5)*.48+(hair.y-.5)*.52;
    let silk=material==37u||id==52u;
    c*=1.+textureFade*(thread*.48+rough*.21);
    spec=select(.058,.136,silk);
    glossy=select(21.,41.,silk);
    let sweep=1.-abs(n.y-.33+.18*thread);
    let sheen=smoothstep(.71,.99,sweep)*(.46+.54*ndv);
    c+=base*sheen*select(.036,.122,silk);
    c+=vec3f(.062,.041,.046)*rim;
  } else if(id==9u){
    c*=1.+textureFade*rough*.064;
    spec=.061;
    glossy=34.;
  } else if(id==51u){
    // Saturated irises read even under a hood. The catchlight follows
    // the camera while the painted limbal ring follows the eyeball.
    spec=.34;
    glossy=91.;
    emit=albedo*.42;
  } else if(id==53u){
    let ridge=smoothstep(.31,.67,strokes.b+.38*rough);
    c*=.93+.14*ridge+.18*rim;
    spec=.18+.22*ridge;
    glossy=52.;
    n=normalize(n+vec3f(rough,strokes.g-.5,grain.b-.5)*textureFade*.083);
  } else if(id==54u){
    metal=.89;
    spec=1.44;
    glossy=92.;
    c*=.94+.14*grain.r;
  } else if(id==55u){
    // Colour absorption through the deep centre, skylight on the thin rim.
    let edge=pow(max(0.,1.-ndv),2.4);
    let wave=.5+.5*cos(17.*f.original.y+5.*f.original.x+rough*.36);
    c*=.76+.14*wave+.68*edge;
    spec=.78;
    glossy=104.;
    emit=albedo*(.14+.32*edge)+vec3f(.081,.163,.182)*edge;
  } else if(id==2u||id==3u){
    metal=select(.69,.86,id==3u);
    spec=select(1.25,1.86,id==3u);
    glossy=mix(48.,129.,strokes.y);
    let patina=paint(f.original,f.localNormal,bindX,bindY,1.72);
    let wear=smoothstep(.517,.64,.54*patina.r+.31*strokes.g+.13*strokes.w);
    c*=.88+.264*grain.r+textureFade*((strokes.w-.5)*.23+rough*.21);
    c=mix(c,c*.64+.079,wear*.87);
    n=normalize(n+vec3f(rough,patina.y-.5,strokes.g-.5)*textureFade*.095);
  }`;
// Coverage below one fades an entire rig as a single silhouette. Values
// above one select complementary halves of a panorama, clouds and all.
const coverageMask = /* wgsl */ `
  if(f.coverage!=1.){
    let threshold=fract(52.982*fract(dot(floor(f.clip.xy),vec2f(.06711056,.00583715))));
    var hidden=threshold>=f.coverage;
    if(f.coverage>1.){
      let pixel=f.clip.xy*u.passage.z;
      let curl=.017*sin(pixel.y*22.+u.eye.w*3.)+.028*sin(pixel.y*6.-u.eye.w);
      let distance=select(pixel.x,1.-pixel.x,u.passage.y>0.);
      let entering=distance+curl+.08*(threshold-.5)<u.passage.x*1.18-.09;
      hidden=entering!=(f.coverage>2.5);
    }
    if(hidden){discard;}
  }
`;
// Flat cards shaded as rolling volumes. Red holds the age, green a seed and
// blue the tone, so one mesh and one batch serve every explosion.
const blazeTones = /* wgsl */ `
struct Tone { hot:vec3f, mid:vec3f, deep:vec3f, lit:vec3f, shade:vec3f }
fn blazeTone(id:u32)->Tone {
  switch(id){
    case 1u: {return Tone(vec3f(2.3,3.3,4.),vec3f(.51,1.62,2.9),vec3f(.13,.52,1.12),vec3f(.7,.9,1.08),vec3f(.19,.34,.56));}
    case 2u: {return Tone(vec3f(3.7,3.1,4.9),vec3f(1.48,.72,3.4),vec3f(.31,.11,.92),vec3f(.36,.31,.53),vec3f(.066,.045,.14));}
    case 3u: {return Tone(vec3f(3.1,3.9,.94),vec3f(1.06,2.05,.14),vec3f(.19,.53,.05),vec3f(.41,.6,.2),vec3f(.066,.14,.043));}
    case 4u: {return Tone(vec3f(2.7,3.9,4.8),vec3f(.31,1.68,3.),vec3f(.055,.36,.92),vec3f(.31,.43,.62),vec3f(.045,.075,.17));}
    case 5u: {return Tone(vec3f(.6),vec3f(.5),vec3f(.4),vec3f(.61,.49,.37),vec3f(.21,.155,.12));}
    case 6u: {return Tone(vec3f(1.),vec3f(.9),vec3f(.8),vec3f(.93,1.,1.09),vec3f(.41,.5,.65));}
    default: {return Tone(vec3f(5.,3.3,1.15),vec3f(3.1,.83,.055),vec3f(.8,.07,.014),vec3f(.235,.19,.18),vec3f(.031,.024,.031));}
  }
}
`;
// Emit no discard instructions in the ordinary opaque program. Even a discard
// guarded by a constant can prevent early depth rejection on Metal.
const explosionCards = /* wgsl */ `
  if(id==${Mat.Blaze}u){
    let age=f.tint.r;
    let seed=f.tint.g;
    let kind=u32(round(f.tint.b*255.));
    let tone=blazeTone(kind);
    let uv=Mapping(f.original.xz,bindX.xz,bindY.xz);
    let r=length(uv.p);
    // Every sample drifts outward and up. Folding the noise about its mean
    // creases the fire. The soot keeps the plain noise, lit from the sun's side.
    let spread=.36-.08*age;
    let drift=vec2f(seed*7.13,seed*3.71)-vec2f(0.,.21)*age;
    let large=mask(uv,vec2f(spread),drift);
    let curl=(large.rg-vec2f(.48,.5))*.16;
    let rate=vec2f(spread*select(.27,.17,kind>=5u));
    let fold=mask(uv,rate,drift.yx+curl).g;
    let lobes=smoothstep(0.,.2,abs(fold-.5));
    let sunward=vec2f(dot(u.sun.xyz,u.right.xyz),dot(u.sun.xyz,u.up.xyz));
    let relief=fold-mask(uv,rate,drift.yx+curl+sunward*.021).g;
    let bulk=clamp((large.r-.48)*3.1,-.5,.5);
    // Holes open from the rim inward as the cloud thins.
    let body=1.-r-.3*(.5-bulk)-.11*(1.-lobes)-.72*smoothstep(.46,1.,age)*(.62-bulk*.7);
    let density=smoothstep(.0,.09+.24*age,body);
    let globe=dot(uv.p,sunward);
    let light=clamp(.47+globe*.44+relief*1.9+bulk*.21,0.,1.);
    let soot=mix(tone.shade,tone.lit,light);
    let heat=1.2-age*2.05-r*.62+bulk*.62+(lobes-.5)*.42;
    var flame=mix(tone.deep,tone.mid,smoothstep(.16,.52,heat));
    flame=mix(flame,tone.hot,smoothstep(.61,1.13,heat));
    let burning=select(smoothstep(.02,.31,heat),0.,kind>=5u);
    // The fire lights the creases of the soot that has already closed over it.
    let bounce=tone.mid*(.17*(1.-lobes)*(1.-smoothstep(.2,.72,age)))*select(1.,0.,kind>=5u);
    let sight=.34+.66*smoothstep(.002,.047,(1.+dot(eye,u.fwd.xyz))/(u.up.w*u.up.w));
    return vec4f(mix(soot+bounce,flame,burning),
      min(.985,f.tint.a*density)*min(sight,clarity(eye,dep))*smoothstep(.4,1.9,dep));
  }
  if(id==${Mat.Scorch}u){
    let uv=Mapping(f.original.xz,bindX.xz,bindY.xz);
    let shift=vec2f(f.tint.g*5.3,f.tint.g*2.9);
    let tone=blazeTone(u32(round(f.tint.b*255.)));
    let large=mask(uv,vec2f(.39),shift);
    let small=mask(uv,vec2f(.23),shift.yx);
    // Streaks thrown outward break the round edge of the stain.
    let a=atan2(uv.p.y,uv.p.x);
    let streak=.5+.5*sin(a*9.+f.tint.g*40.+(large.r-.5)*8.);
    let r=length(uv.p)+(large.r-.48)*.47+(small.g-.5)*.23-.12*streak;
    let soot=(1.-smoothstep(.24,.79,r))*(.68+.32*small.g);
    let vein=1.-smoothstep(.0,.052,abs(small.g-.5+.27*(large.g-.5)));
    let ember=vein*f.tint.r*(1.-smoothstep(.2,.66,r));
    let char=tone.shade*.32;
    return vec4f(char+tone.mid*ember*1.25,f.tint.a*max(soot,ember));
  }
  if(id==${Mat.Blastwave}u){
    let uv=Mapping(f.original.xz,bindX.xz,bindY.xz);
    let r=length(uv.p);
    let tone=blazeTone(u32(round(f.tint.b*255.)));
    let torn=mask(uv,vec2f(.31),vec2f(f.tint.g*6.7,f.tint.g*2.3)).g;
    let front=smoothstep(.9,.965,r)*(1.-smoothstep(.975,1.,r));
    let wake=smoothstep(.42,.95,r)*(1.-smoothstep(.95,1.,r))*smoothstep(.36,.68,torn);
    return vec4f(mix(tone.mid,tone.hot,front),f.tint.a*(.36*front+.62*wake));
  }
`;
const combatMaterials = /* wgsl */ `
  // Fade layered combat fire and smoke in a narrow cone about the reticle.
  // Keep the flame tips and outer silhouette, including on an aiming zoom.
  var aimClearance=1.;
  if(id==${Mat.BlastFire}u){
    let sight=.28+.72*smoothstep(.002,.047,(1.+dot(eye,u.fwd.xyz))/(u.up.w*u.up.w));
    aimClearance=min(sight,clarity(eye,dep));
  }
  if(id==32u || id==${Mat.BlastFire}u){
    let y=clamp(f.original.y,0.,1.);
    let plume=mask(Mapping(f.p.xy,dx.xy,dy.xy),vec2f(2.2,1.17),-vec2f(.153,.922)*t);
    let h=clamp(y*.98+.38*(plume.x-.5)+.28*(plume.y-.5)+.19*(1.-ndv),0.,1.);
    let orange=mix(vec3f(3.393,2.104,.219),vec3f(2.882,.412,.016),smoothstep(.064,.634,h));
    let color=mix(orange,vec3f(.887,.023,.011),smoothstep(.576,.97,h));
    let opacity=f.tint.a*(1.-smoothstep(.702,1.,h))*(.219+.781*ndv);
    return vec4f(color*albedo,opacity*aimClearance);
  }
  if(id==33u){
    let r=length(f.original.xz);
    let mist=textureSampleGrad(brush,wrap,f.original.xz*.281+f.p.xz*.413-vec2f(.019,.087)*t,
      bindX.xz*.281+dx.xz*.413,bindY.xz*.281+dy.xz*.413);
    let density=smoothstep(.329,.682,.563*mist.x+.437*mist.y);
    return vec4f(albedo,f.tint.a*density*(1.-smoothstep(.17,1.,r)));
  }
  if(id==${Mat.Glass}u){
    // Rim-lit facets, independent of the region's ambient colour.
    let key=.76+.54*max(0.,dot(n,vec3f(-.48,.76,.44)));
    let edge=pow(1.-ndv,3.);
    return vec4f(albedo*key+edge*(.47*albedo+vec3f(.09,.15,.19)),f.tint.a*(.46+.54*clarity(eye,dep)));
  }
  if(id==${Mat.Eclipse}u){
    // Keep an unlit core inside a very narrow, bright gravitational lens.
    let edge=pow(1.-ndv,3.);
    let c=vec3f(.009,.002,.023)+edge*(albedo*3.+vec3f(.25,.03,.17));
    return vec4f(c,f.tint.a);
  }
  if(id==${Mat.Liquid}u){
    let reflection=reflect(-eye,n);
    let sky=smoothstep(.04,.77,reflection.y);
    let glint=smoothstep(.929,.989,dot(reflection,vec3f(-.461,.792,-.4)));
    let lip=smoothstep(.29,.92,1.-ndv);
    let liquid=albedo*(.62+sky*.7+lip*.71);
    let highlight=vec3f(.91,1.,.72)*(glint*1.72+lip*.31);
    return vec4f(liquid+highlight,f.tint.a*(.63+.34*lip)*clarity(eye,dep));
  }
`;

/** Rain on level terrain. The uniform test skips it in dry weather. */
const wetGround = /* wgsl */ `  if(u.sightCount.z>0.&&terrain&&viewNorm.y>.6){
    // Rain darkens level ground and gathers in shallow, sky-lit puddles.
    let level=u.sightCount.z*smoothstep(.6,.94,viewNorm.y);
    let puddle=level*smoothstep(.56-.13*level,.63-.13*level,grain.x+.12*rough)*(1.-.6*smoothstep(14.,46.,dist));
    c*=mix(vec3f(1.),vec3f(.47,.54,.63),level*.7+puddle*.3);
    n=normalize(mix(n,viewNorm,puddle*.8));
    emit+=mix(u.horizon.rgb,u.zenith.rgb,ndv)*puddle*(.07+.42*rim);
    spec+=.12*level+.4*puddle;
    glossy=mix(glossy,96.,puddle);
  }
`;

/** Only the blended layers carry the explosion cards. Terrain and actors would
 * otherwise pay for the longer program on every pixel. */
export const sceneSource = (masked: boolean, blended = false) =>
  globals +
  mesh +
  /* wgsl */ `
@group(0) @binding(3) var shadows:texture_depth_2d;
@group(0) @binding(4) var checker:sampler_comparison;
@group(0) @binding(5) var brush:texture_2d<f32>;
@group(0) @binding(6) var wrap:sampler;
struct Visible {
  @builtin(position) clip:vec4f,
  @location(0) p:vec3f,
  @location(1) n:vec3f,
  @location(2) surface:vec4f,
  @location(3) original:vec3f,
  // Instance opacity also selects the HDR depth encoding. Interpolating
  // even a constant 1.0 can round it into the translucent range.
  @location(4) @interpolate(flat) tint:vec4f,
  @location(5) shadow:vec3f,
  @location(6) localNormal:vec3f,
  @location(7) @interpolate(flat) coverage:f32,
  @location(8) road:f32,
}
@vertex fn vertexMain(v:Vertex) -> Visible {
  let m=pose(v);
  let p=deform(v,m);
  let mat=mat3x3f(m.x.xyz,m.y.xyz,m.z.xyz);
  let len2=m.x.xyz*m.x.xyz+m.y.xyz*m.y.xyz+m.z.xyz*m.z.xyz;
  let n=normalize((v.n/max(len2,vec3f(0.0000001))) *mat);
  var tint=m.tint;
  var coverage=1.;
  if(tint.r<0.){
    let packed=u32(-1.-tint.r);
    tint.r=f32(packed&255u)/255.;
    coverage=f32(packed>>8u)/255.;
  }
  // Separate the Open World route weight before interpolation. Even at an
  // MSAA silhouette, a thin road shoulder cannot turn into another material.
  let marker=${128 + Mat.Field}.;
  let road=max(0.,v.surface.a*255.-marker)/${FIELD_LEVELS}.;
  let surface=vec4f(v.surface.rgb,min(v.surface.a,marker/255.));
  return Visible(u.camera*vec4f(p,1.),p,n,surface,v.p,tint,shadowPosition(p),v.n,coverage,road);
}
fn visibility(uvz:vec3f,normal:vec3f) -> f32{
  let border=smoothstep(.87,.99,max(abs(uvz.x),abs(uvz.y)));
  if(border>=.999 || uvz.z<0. || uvz.z>1.){return 1.;}
  let uv=uvz.xy*vec2f(.5,-.5)+.5;
  // Follow the receiver plane at each filter tap. At sunset a flat road
  // can span several depth texels per row. Only the bilinear footprint
  // needs a bias, independent of the radius of the four-tap filter.
  let s=1./vec2f(textureDimensions(shadows));
  let unit=2.*s.x*u.tangent.w/u.shadow.w;
  let light=dot(normal,u.sun.xyz);
  let plane=vec2f(-dot(normal,u.tangent.xyz),dot(normal,u.binormal.xyz));
  let slope=plane*sign(light)/max(abs(light),.217);
  let bias=(.39+abs(slope.x)+abs(slope.y))*unit;
  let z=uvz.z+bias;
  if(u.binormal.w>.5){return mix(textureSampleCompareLevel(shadows,checker,uv,z),1.,border);}
  let x=vec2f(.72,.31);
  let y=vec2f(-.31,.72);
  let zx=unit*dot(slope,x);
  let zy=unit*dot(slope,y);
  var a=textureSampleCompareLevel(shadows,checker,uv-x*s,z-zx);
  a+=textureSampleCompareLevel(shadows,checker,uv-y*s,z-zy);
  a+=textureSampleCompareLevel(shadows,checker,uv+x*s,z+zx);
  a+=textureSampleCompareLevel(shadows,checker,uv+y*s,z+zy);
  return mix(a*.25,1.,border);
}
fn projection(p:vec3f,n:vec3f)->vec2f {
  let a=abs(n);
  if(a.y>=max(a.x,a.z)){return p.xz;}
  return select(p.xy,p.zy,a.x>=a.z);
}
// Derivatives are taken before material branches and cutouts. Project the
// derivatives in the same plane as the centre, even across a UV seam.
struct Mapping {
  p:vec2f,
  dx:vec2f,
  dy:vec2f,
}
fn swapAxes(m:Mapping)->Mapping {
  return Mapping(m.p.yx,m.dx.yx,m.dy.yx);
}
fn mask(m:Mapping,rate:vec2f,offset:vec2f)->vec4f {
  // Offsets animate a ripple or warp a fibre. Do not feed noisy warped
  // neighbours back into the gradients and blur the stroke they describe.
  return textureSampleGrad(brush,wrap,m.p*rate+offset,m.dx*rate,m.dy*rate);
}
fn paint(p:vec3f,n:vec3f,dx:vec3f,dy:vec3f,rate:f32)->vec4f {
  // Triplanar paint stays in bind space as the actor moves.
  let f=n*n;
  let a=f*f*f;
  let k=a/max(.00001,a.x+a.y+a.z);
  let u=p*rate;
  let x=dx*rate;
  let y=dy*rate;
  return textureSampleGrad(brush,wrap,u.xy,x.xy,y.xy)*k.z+
    textureSampleGrad(brush,wrap,u.xz,x.xz,y.xz)*k.y+
    textureSampleGrad(brush,wrap,u.zy,x.zy,y.zy)*k.x;
}
fn luminance(c:vec3f)->f32 {return dot(c,vec3f(.24,.68,.08));}
fn fog(p:vec3f,eye:vec3f,d:f32,c:vec3f)->vec3f {
  // Keep the near bank and the far side of the arena distinct. The
  // denser layer sits behind the battlefield and in the ravines below.
  let distance=max(0.,d-u.sunlight.w);
  let density=(.36+.64*smoothstep(14.,88.,distance))*(1.-.296*smoothstep(10.,40.,p.y));
  let factor=exp(-distance*u.horizon.w*(density+.062*max(0.,-p.y)));
  let color=mix(u.mist.rgb,u.horizon.rgb,smoothstep(.11,.78,-eye.y)*.56);
  let haze=pow(max(0.,dot(-eye,u.sun.xyz)),8.)*.19*u.sun.w;
  var mist=color+haze*u.sunlight.rgb;
  if(u.presentation.w>0.){
    let cone=max(0.,dot(-eye,normalize(vec3f(u.presentation.yz,1.))));
    let frost=pow(cone,32.)*.158+pow(cone,94.)*.174;
    let low=1.-smoothstep(-2.,7.,p.y);
    mist=color+u.sunlight.rgb*(.034+frost*(.15+.62*low));
  }
  return mix(mist,c,factor);
}
// A sphere intersecting the visible floor. The radius shortens uphill and
// across a channel exactly as a distance check does in the simulation. The
// arc itself uses the horizontal direction, including for hanging towers.
fn fields(rgb:vec3f,terrain:bool,p:vec3f,n:vec3f,dist:f32)->vec3f {
  if(!terrain || n.y<.497 || (u.fieldCount.x<.5 && u.report.x<=0.)){return rgb;}
  var painted=killDensity(rgb,p.xz);
  let t=u.eye.w;
  let aa=clamp(dist*.00197,.016,.091);
  for(var i=0u;i<u32(u.fieldCount.x);i++){
    let f=u.fields[i];
    let delta=p-f.origin.xyz;
    let radius=f.origin.w;
    let distance2=dot(delta,delta);
    if(distance2>(radius+aa)*(radius+aa)){continue;}
    let distance=sqrt(distance2);
    let radial=length(delta.xz);
    let width=max(aa,.052);
    let d=distance-radius;
    let strength=f.color.w;
    let isWarning=f.sector.w>=0.;
    var coverage=1.-smoothstep(-aa,aa,d);
    var edge=1.-smoothstep(width-aa,width+aa,abs(d));
    if(f.sector.w < -1.){
      // Mortars reject targets within a horizontal cylinder even on a slope.
      let inside=radial+f.sector.w+1.;
      if(inside < -aa){continue;}
      edge=max(edge,1.-smoothstep(width-aa,width+aa,abs(inside)));
      coverage*=smoothstep(-aa,aa,inside);
    }
    if(f.sector.z>-.9999){
      let horizontal=dot(delta.xz,f.sector.xy);
      let gap=(horizontal-radial*f.sector.z)/max(.21,sqrt(max(0.,1.-f.sector.z*f.sector.z)));
      if(gap< -aa){continue;}
      let sectorSide=1.-smoothstep(.0,width+aa,abs(gap));
      edge=max(edge,sectorSide);
      coverage*=smoothstep(-aa,aa,gap);
    }
    let forward=dot(delta.xz,f.sector.xy);
    let across=dot(delta.xz,vec2f(-f.sector.y,f.sector.x));
    let stripes=.5+.5*cos(across*17.+forward*15.-t*3.);
    var fill=.119+smoothstep(-.526,0.,d)*.178;
    if(isWarning){
      let k=f.sector.w;
      let sweep=abs(distance-radius*(1.-k));
      edge=max(edge,(1.-smoothstep(.0,width+aa,sweep))*.786);
      fill=.199+k*.141+.177*smoothstep(.35,.68,stripes);
    }else if(d < -.086&&d>-.274){
      let theta=atan2(across,forward);
      let dash=smoothstep(.134,.34,cos(theta*round(radius*4.3)-t*1.94));
      edge=max(edge,dash*.735*(1.-smoothstep(.0,aa+.019,abs(d+.161))));
    }
    let opacity=strength*clamp(max(edge*.961,coverage*fill),0.,1.);
    painted=mix(painted,f.color.rgb*(1.021+edge*.467),opacity);
  }
  return painted;
}
${densitySource + terrainSource}
${fieldSource}
// A projected patch for each prioritized silhouette. Only the fragment in
// front of the subject softens. Neither actors nor the depth pass change.
fn clarity(eye:vec3f,depth:f32)->f32{
  let ray=vec2f(dot(-eye,u.right.xyz),dot(-eye,u.up.xyz))/max(.001,dot(-eye,u.fwd.xyz));
  var a=1.;
  for(var i=0u;i<u32(u.sightCount.x);i++){
    let s=u.sightlines[i];
    let delta=ray-s.xy;
    let attenuation=.21+.79*smoothstep(.04,1.18,dot(delta,delta)*s.w);
    a=min(a,mix(attenuation,1.,smoothstep(s.z-.42,s.z,depth)));
  }
  return a;
}
${blended ? blazeTones : ''}
@fragment fn fragmentMain(f:Visible) -> @location(0) vec4f {
  let packed=u32(round(f.surface.a*255.));
  let material=packed & 127u;
  let terrain=packed>=128u;
  let fabric=select(1u,12u,material==36u||material==37u);
  let fieldGround=terrain&&material==${Mat.Field}u;
  let id=select(select(material,fabric,material>=35u&&material<=39u),8u,material==40u||fieldGround);
  let dx=dpdx(f.p);
  let dy=dpdy(f.p);
  let bindX=dpdx(f.original);
  let bindY=dpdy(f.original);
  let floorUV=Mapping(f.p.xz,dx.xz,dy.xz);
  let footprint=max(abs(dx.xz),abs(dy.xz));
  ${masked ? coverageMask : ''}
  let eye=normalize(u.eye.xyz-f.p);
  let dist=length(u.eye.xyz-f.p);
  let dep=1./f.clip.w;
  let viewNorm=normalize(f.n);
  var n=select(-viewNorm,viewNorm,dot(eye,viewNorm)>0.);
  let ndv=max(.0,dot(n,eye));
  let rim=(1.-ndv)*(1.-ndv);
  let t=u.eye.w;
  // A build preview keeps the original albedo. Tint the silhouette after
  // lighting so the overlapping parts of a complicated model stay legible.
  let preview=f.tint.a>1.9;
  // MSAA can shade a thin triangle at a centre outside its covered area.
  // Keep the interpolated UNORM pigment in range before squaring it for
  // lighting, or a single extrapolated value can flood the bloom pass.
  let pigment=saturate(f.surface.rgb);
  let base=select(pigment*f.tint.rgb,pigment,preview);
  var albedo=base*base;
  // A defeated actor still occupies its ordinary instanced mesh. Consume
  // its silhouette in bind space so glowing fragments follow falling limbs.
  let dissolving=f.tint.a<0.;
  let alphaOut=select(dep,f.tint.a,!dissolving && f.tint.a<1.);
  var fringe=vec3f(0.);
  if(dissolving){
    let p=f.original;
    let uv=p.xy*vec2f(.65,.39)+p.z*vec2f(.27,-.23);
    let grit=textureSampleGrad(brush,wrap,uv,
      bindX.xy*vec2f(.65,.39)+bindX.z*vec2f(.27,-.23),
      bindY.xy*vec2f(.65,.39)+bindY.z*vec2f(.27,-.23));
    let noise=clamp(.5+(grit.r-.5)*1.84+(grit.a-.5)*.51,.0,1.);
    let rise=smoothstep(-.044,1.947,p.y+.193*sin(p.x*8.371+p.z*6.574));
    let margin=.018+rise*.588+noise*.374-clamp(-f.tint.a,0.,1.);
    ${masked ? 'if(margin<0.){discard;}' : ''}
    let glow=1.-smoothstep(.0,.083,margin);
    fringe=glow*mix(vec3f(1.59,.196,.059),vec3f(2.78,1.423,.461),glow);
  }
  if(id==22u||id==23u){
    let r=clamp(length(f.original.xz),0.,1.);
    if(id==22u){return vec4f(albedo,f.tint.a*(1.-smoothstep(.0,1.,r)));}
    return vec4f(albedo,f.tint.a*(1.-r)*(1.-r));
  }
  if(id==24u || id==25u){
    let edge=abs(sin((f.p.x-f.p.z)*9.+t*4.));
    let k=select(1.,.52+.7*smoothstep(.65,.72,edge),id==25u);
    return vec4f(albedo*2.*k,f.tint.a);
  }
  if(id==41u || id==42u){
    // Endpoints carry different widths. X and Z hold the respective
    // signed distances, so their sum remains continuous along the ribbon.
    let beam=id==42u;
    let x=abs(f.original.x+f.original.z);
    let core=1.-smoothstep(.0,.346,x);
    let wing=1.-smoothstep(.011,1.,x);
    let tip=smoothstep(.0,.136,f.original.y)*(1.-smoothstep(.931,1.,f.original.y));
    let along=select((.37+.63*f.original.y)*tip,.84+.16*tip,beam);
    let visibility=select(smoothstep(.79,5.63,dep),.07+.93*smoothstep(.19,4.14,dep),beam);
    let color=mix(albedo,vec3f(1.),core*select(.412,.671,beam));
    let center=length(vec2f(dot(eye,u.right.xyz),dot(eye,u.up.xyz)))/u.up.w;
    let clearAim=mix(.429,1.,max(smoothstep(.058,.367,center),smoothstep(4.7,9.,dep)));
    let alpha=f.tint.a*visibility*along*clearAim*(.37*wing+.63*core);
    return vec4f(color*select(2.42,2.52,beam),alpha);
  }
  // Unlit surfaces still share the surrounding air. The atlas has zero fog.
  if(id==18u){return vec4f(fog(f.p,eye,dist,albedo),dep);}
  ${blended ? explosionCards : ''}
  ${combatMaterials}
  if(id==${Mat.Stream}u){
    // Two scales of advected brush noise pull fine filaments away from
    // a hotter core. UVs follow the curved strip, independent of the eye.
    let uv=Mapping(f.original.yx,bindX.yx,bindY.yx);
    let eddy=mask(uv,vec2f(.71,.23),vec2f(-t*.39,.051*t));
    let grain=mask(uv,vec2f(1.41,.4),vec2f(-t*.77,0.)+eddy.xy*.12);
    let u=uv.p.x;
    let v=uv.p.y;
    let drift=(eddy.r-.5)*.28+(grain.r-.5)*.071+.073*sin(uv.p.x*16.-t*5.);
    let d=abs(v+drift);
    let intensity=.42+.42*eddy.r+.37*grain.a;
    let core=1.-smoothstep(.005,.127,d);
    let flame=1.-smoothstep(.04,.67,d+.28*(.54-grain.r));
    let wisps=smoothstep(.43,.88,grain.a+.51*(eddy.g-.5));
    let trail=(1.-smoothstep(.12,1.,abs(v)))*intensity;
    let flow=smoothstep(.0,.22,u)*(1.-smoothstep(.88,1.,u));
    let energy=albedo*(.096+flame*.82+wisps*.91+core*2.7)+vec3f(1.16)*core*core;
    let alpha=trail*(.32+.52*flame+.41*wisps+.39*core);
    return vec4f(energy,f.tint.a*flow*min(1.,alpha)*smoothstep(.81,2.64,dep));
  }
  if(id==${Mat.Plume}u){
    // A turbulent pocket of coloured fog with a hot, irregular inside.
    let uv=Mapping(f.original.xz,bindX.xz,bindY.xz);
    let seed=f.p.xz*.043+vec2f(.031,-.127)*t;
    let large=mask(uv,vec2f(.53),seed);
    let small=mask(uv,vec2f(1.17),seed*1.52+.22*large.xy);
    let density=.69*large.r+.31*small.g;
    let r=length(uv.p);
    let h=clamp(r+1.23*(.51-density),0.,1.);
    let hot=1.-smoothstep(.03,.46,h);
    let smoke=1.-smoothstep(.09,.85,h);
    let edge=1.-smoothstep(.61,1.,r);
    let color=albedo*(.07+.58*smoke+2.31*hot)+vec3f(.45*hot*hot);
    return vec4f(color,f.tint.a*edge*smoke*smoothstep(.96,2.93,dep)*clarity(eye,dep));
  }
  if(id==${Mat.Cinder}u){
    // Sample in the meteor's rotating frame so its molten seams stay
    // attached to the crust, even when the rock is spinning rapidly.
    let crust=paint(f.original,f.localNormal,bindX,bindY,.62);
    let vein=abs(crust.r+.24*(crust.g-.5)-.49);
    let heat=1.-smoothstep(.015,.116,vein);
    let lava=mix(vec3f(.21,.009,.018),vec3f(3.12,.24,.009),heat);
    let center=vec3f(3.3,1.51,.27)*(1.-smoothstep(.0,.038,vein));
    return vec4f(lava+center+rim*vec3f(2.84,.42,.061),dep);
  }
  if(id==34u){
    let light=2.03+.292*sin(1.472*t+4.11*f.p.x+2.6*f.p.y);
    return vec4f(fog(f.p,eye,dist,albedo*light),dep);
  }
  if(id==4u||id==5u||id==17u){
    let k=select(2.2,5.2,id==5u||id==17u);
    let value=fog(f.p,eye,dist,albedo*k+.06);
    return vec4f(value+fringe,alphaOut);
  }
  if(id==21u){
    // Latitude and the day-night boundary belong to the sphere. They
    // stay in place as the camera moves around its equatorial rings.
    let rift=u32(u.fieldCount.w)==amethyst;
    let latitude=dot(n,select(vec3f(-.338,.929,.164),vec3f(.399,.903,.161),rift));
    let cloud=textureSampleLevel(brush,wrap,n.xz*vec2f(.293,.413)+latitude*.582,0.);
    let band=sin(22.*latitude+.433*n.x+cloud.g*3.13);
    let pigment=mix(albedo,albedo*1.692+vec3f(.129,.067,.121),
      smoothstep(.237,.627,.361*band+.182*cloud.r+.519*cloud.g));
    let light=smoothstep(-.072,.434,dot(n,normalize(vec3f(-.77,.64,.417))));
    let atmosphere=select(vec3f(.269,.753,1.32),vec3f(.697,.256,1.36),rift);
    let globe=pigment*(.177+1.527*light)+atmosphere*(.064+.914*rim)*(.396+1.447*light);
    return vec4f(mix(globe,fog(f.p,eye,dist,globe),.3),dep);
  }
  if(id==13u){
    let tone=mix(.72,1.1,n.y*.5+.5)+max(0.,dot(n,u.sun.xyz))*.5;
    return vec4f(fog(f.p,eye,dist,albedo*tone),dep);
  }
  let world=f.p;
  if(id==28u){
    let brushA=mask(floorUV,vec2f(.08),vec2f(.012,.017)*t);
    let wave=mask(floorUV,vec2f(.145,.26),brushA.yy*.103-vec2f(.011,.026)*t);
    let coast=1.-smoothstep(5.4,11.,length(world.xz));
    let foam=smoothstep(.625,.69,.52*brushA.g+.48*wave.x);
    let spark=.63*smoothstep(.542,.727,wave.x)*smoothstep(.835,.947,wave.w);
    let deep=albedo*(.51+.64*wave.y);
    let color=mix(deep,vec3f(.024,.219,.258),coast*(.25+.84*brushA.r));
    return vec4f(color+vec3f(.156,.425,.497)*(foam+spark),dep);
  }
  let actorSurface=id==1u||id==2u||id==3u||id==9u||id==11u||id==12u||id>=50u;
  let normal=select(select(n,f.localNormal,actorSurface),vec3f(0.,1.,0.),fieldGround);

  // Static terrain batches bake all their transforms in level metres. Keep
  // those metres, and their derivatives, when the scout table is scaled.
  let modelSpace=terrain||actorSurface;
  let coord=projection(select(world,f.original,modelSpace),normal);
  let mapping=Mapping(coord,
    projection(select(dx,bindX,modelSpace),normal),
    projection(select(dy,bindY,modelSpace),normal));
  var grain:vec4f;
  var strokes:vec4f;
  if(actorSurface){
    grain=paint(f.original,normal,bindX,bindY,.869);
    strokes=paint(f.original,normal,bindX,bindY,2.75);
  }else{
    grain=mask(mapping,vec2f(.079),vec2f(0.));
    strokes=mask(mapping,vec2f(.25),vec2f(0.));
  }
  let textureFade=select(1.-smoothstep(8.,45.,dist),1.-smoothstep(2.6,10.2,dist),actorSurface);
  let rough=grain.y*.55+strokes.z*.45-.5;
  var metal=0.;
  var spec=.06;
  var glossy=18.;
  var emit=vec3f(0.);
  var c=albedo;
${wearables} else if(id==6u){
    metal=.52;
    spec=1.6;
    glossy=68.;
    emit=albedo*(.75+rim*.98+sin(t*2.+f.p.y*2.7)*.164);
    c*=1.13;
  } else if(id==7u||id==26u){
    let leaves=mask(mapping,vec2f(.44),vec2f(grain.y*.134));
    let scale=smoothstep(.417,.669,leaves.g+rough*.43);
    c*=.696+grain.r*.367+scale*.248;
    c=mix(c,c*vec3f(1.233,1.108,.831),smoothstep(.497,.611,strokes.b)*max(0.,n.y));
    spec=.035;
  } else if(fieldGround){
    let paintwork=fieldPaint(mapping,base,saturate(f.road),grain,strokes);
    c=paintwork.color;
    spec=paintwork.spec;
    glossy=32.;
    n=normalize(n+vec3f(paintwork.slope.x,0.,paintwork.slope.y));
  } else if(id==8u||id==15u||id==16u||id==20u||id==27u||id==29u||id==30u){
    let style=u32(u.fieldCount.w);
    let extent=length(max(abs(mapping.dx),abs(mapping.dy)));
    let fine=1.-smoothstep(.028,.171,extent);
    let v=grain.x*.62+strokes.y*.38;
    let pooled=smoothstep(.452,.664,v+grain.g*.067);
    let grit=grain.g*.52+strokes.g*.48-.5;
    c*=(.73+.54*v+textureFade*rough*.28);
    let edge=smoothstep(.54,.65,grain.y+rough*.25);
    c=mix(c,c*1.17,edge);
    if(id==20u && !terrain){c+=vec3f(.18)*smoothstep(.95,.99,strokes.b)*textureFade;}
    if(id==20u && terrain){
      // Breezes push the powder into soft, blue-edged drifts, interrupted
      // by the same wind-packed ice that clings to the neighbouring stone.
      let drift=smoothstep(.398,.584,grain.x+.21*grit+(strokes.g-.5)*.103*fine);
      let crust=(1.-drift)*smoothstep(.42,.646,strokes.r+grain.g*.13);
      c*=mix(vec3f(.631,.829,1.003),vec3f(1.25,1.18,1.116),drift);
      c+=vec3f(.194)*smoothstep(.916,.99,strokes.b)*fine;
      spec=.061+.233*crust;
      glossy=36.;
      n=normalize(n+vec3f(grit,0.,rough)*(.121*textureFade+.145*crust));
    }
    if(id==8u && terrain && material!=40u && style==shale){
      // Exposed strata continue across the mine's faceted rock faces.
      let bed=fract(.611*f.original.y+.96*grain.x+strokes.g*.164);
      let vein=smoothstep(.287,.445,bed)*(1.-smoothstep(.466,.557,bed));
      c*=.77+.42*grain.x+.17*vein;
      c+=vec3f(.052,.026,.008)*vein*pooled;
    }
    if(id==16u && n.y>=.917){
      // Low-slope walkable roofs use broader, staggered slate, laid to
      // the level's axes so the course stays continuous across spans.
      let k=mapping.p/vec2f(.768,.545);
      let tile=k+vec2f(floor(k.y)*.5,0.);
      let row=fract(tile);
      let patina=fract(sin(dot(floor(tile),vec2f(4.451,7.341)))*316.83);
      let edge=min(min(row.x,1.-row.x)*.768,min(row.y,1.-row.y)*.545);
      let width=clamp(.489*extent,.002,.147);
      let joint=1.-smoothstep(.004-width,.012+width,edge);
      let glint=smoothstep(.935-width,.973+width,row.y);
      c*=1.+fine*((patina-.5)*.51+glint*.321-joint*.59*min(1.,.017/width));
      spec=.108;
      glossy=34.;
    }else if(id==16u && abs(n.y)>.21 && abs(n.y)<.917){
      let a=abs(n);
      let roof=select(world,f.original,terrain);
      let face=select(roof.xy,roof.zy,a.x>=a.z);
      let k=face/vec2f(.249,.219);
      let tile=k+vec2f(floor(k.y)*.5,0.);
      let row=fract(tile);
      let seam=min(min(row.x,1.-row.x),row.y);
      let patina=fract(sin(dot(floor(tile),vec2f(4.451,7.341)))*316.83);
      let tilesPerPixel=max(length(mapping.dx),length(mapping.dy))/.219;
      let detail=(1.-smoothstep(16.,62.,dist))*(1.-smoothstep(.26,.9,tilesPerPixel));
      let span=min(.23,.44*tilesPerPixel);
      let shadow=.792+.23*smoothstep(.001-span,.096+span,seam);
      let rim=.16*smoothstep(.851-span,.987+span,row.y);
      c*=mix(1.,(shadow+rim)*(.855+.273*patina),detail);
    }
    if(id==15u||id==30u||id==29u){
      let wall=id==30u;
      let curb=id==29u;
      let floorStone=!wall && !curb && n.y>select(.92,.552,style==foundry);
      let tile=surfaceTile(mapping.p,style,wall,curb,grit);
      let chipped=rough*.023+(strokes.g-.5)*.021;
      let grout=tile.edge+chipped;
      // Only the footprint across the joint blurs it. A long footprint
      // along the road must not erase the edges running towards the eye.
      let across=vec2f(dot(mapping.dx,tile.slope),dot(mapping.dy,tile.slope));
      let span=clamp(.56*length(across),.005,.42);
      let joint=(1.-smoothstep(.002-span,.019+span,grout))*min(1.,.024/span);
      let wear=smoothstep(.006,.021+span,grout)*(1.-smoothstep(.021,.062+span,grout))*min(1.,.042/span);
      let patina=tile.pigment-.5;
      c*=1.-select(.62,.67,wall)*joint+wear*.194;
      c*=.973+patina*.354*(1.-smoothstep(.11,.413,extent));
      let mineral=smoothstep(.514,.692,strokes.r+rough*.13);
      c=mix(c,c*vec3f(.628,.818,.89),mineral*.73);
      c+=base*wear*vec3f(.043,.027,.009);
      // The top face and the upright masonry both take a small chamfer.
      let slope=tile.slope*wear*.483+vec2f(strokes.g-.5,rough)*textureFade*.129;
      let upright=select(vec3f(slope.x,slope.y,0.),vec3f(0.,slope.y,slope.x),abs(n.x)>abs(n.z));
      n=normalize(n+select(upright,vec3f(slope.x,0.,slope.y),n.y>.92));
      spec=.049+.072*wear;
      if(style==moss){
        let spread=smoothstep(.446,.673,v+.26*grit+.18*patina*fine);
        let mossy=(1.-smoothstep(.027,.221+span,grout))*spread;
        c=mix(c,c*vec3f(.278,.518,.207),mossy*.883);
        c+=vec3f(.066,.099,.022)*mossy*mineral;
      } else if(style==quayside||style==basalt){
        let waterline=pooled*smoothstep(-.02,.054+span,grout);
        c*=mix(vec3f(1.),vec3f(.492,.646,.71),waterline);
        spec+=waterline*.234;
        glossy=33.;
        if(floorStone){
          // A rain slick catches a broken strip of skylight towards
          // grazing angles. Keep the grout and the road arrows legible.
          let pool=smoothstep(.504,.604,grain.r+.109*grit-.053*patina);
          let rain=pool*smoothstep(.005,.039+span,grout)*(.37+.63*fine);
          let skyLight=mix(u.zenith.rgb,u.horizon.rgb,1.-ndv);
          emit+=skyLight*rain*(.038+.204*rim);
          spec+=rain*.419;
          glossy=mix(glossy,102.,rain);
          if(style==basalt){
            let poolMask=smoothstep(.482,.559,grain.y+.16*rough+.081*patina);
            let film=poolMask*smoothstep(.006,.038+span,grout)*(1.-.741*smoothstep(12.,38.,dist));
            let ripple=rainRings(mapping.p,t,extent)*fine;
            let reflection=mix(vec3f(.086,.181,.346),u.horizon.rgb,.196+.373*rim);
            let glimmer=smoothstep(.443,.669,strokes.r+.142*grit);
            c*=mix(vec3f(1.),vec3f(.333,.529,.711),film);
            emit+=reflection*film*(.061+.355*rim+.103*glimmer);
            emit+=vec3f(.114,.181,.235)*ripple*(film+.054);
            spec+=film*.41;
          }
        }
      } else if(style==shale){
        let ore=smoothstep(.451,.605,v+grit*.293);
        let vein=(1.-smoothstep(.001,.032+span,abs(grain.x+grit*.179-.539)));
        c*=mix(vec3f(.664,.751,.924),vec3f(1.124,.957,.826),ore);
        c+=vec3f(.151,.067,.022)*vein*ore*fine;
      } else if(style==frost){
        let powder=grain.r+.18*grit+.144*(strokes.g-.5)*fine;
        let bank=smoothstep(.553,.727,powder+.112*wear+.137*joint);
        c=mix(c,vec3f(.519,.711,.871)*(.836+grit),bank*max(.173,n.y));
        spec+=.189*(1.-bank);
        glossy=47.;
      } else if(floorStone && style==foundry){
        // Oxidation gathers against captive bolts and folded seams.
        let rust=smoothstep(.465,.703,v+.26*grit+.061*patina);
        let bolt=length(tile.corner-.11);
        let stud=1.-smoothstep(.021-span,.044+span,bolt);
        let seat=1.-smoothstep(.049-span,.073+span,bolt);
        let flange=1.-smoothstep(.029-span,.049+span,grout);
        // Dark blue steel with copper rims. Some plates have a row of
        // narrow vents at the short edge with a glimpse of the heat below.
        let margin=1.-smoothstep(.085-span,.109+span,grout);
        let heat=smoothstep(.726,.885,tile.pigment);
        let slot=abs(fract(tile.corner.x*7.5+.383)-.5);
        let slotWidth=min(.39,extent*3.1);
        let vent=(1.-smoothstep(.234-slotWidth,.247+slotWidth,slot))*
          smoothstep(.31-span,.364+span,tile.corner.x)*
          (1.-smoothstep(.071-span,.104+span,abs(tile.corner.y-.237)))*heat*fine;
        c*=mix(vec3f(.294,.501,.816),vec3f(1.216,.571,.427),rust*.773);
        c*=1.+.414*patina*fine;
        c+=vec3f(.238,.127,.057)*(stud+.336*flange+.094*margin)*fine;
        c*=1.-(seat-stud)*.897*fine-.774*vent;
        let inside=smoothstep(.136,.225,tile.corner.y);
        emit+=vec3f(1.192,.21,.036)*vent*(.136+.706*inside);
        metal=.118+(.483*stud+.147*flange)*fine;
        spec=.215;
        glossy=31.;
      } else if(floorStone && style==astrolabe){
        let star=abs(tile.corner.x+tile.corner.y-.192);
        let rule=abs(tile.edge-.124);
        let line=(1.-smoothstep(.002,.014+span,rule))*.351;
        let jewel=1.-smoothstep(.002,.027+span,star);
        let inlay=max(line,jewel)*min(1.,.018/span)*(1.-smoothstep(.017,.113,extent));
        c=mix(c,vec3f(.778,.41,.109),inlay*.647);
        metal=.514*inlay;
        spec+=.283*inlay;
      } else if(floorStone && style==amethyst){
        let cold=smoothstep(.43,.64,v+.13*grit);
        c*=mix(vec3f(.556,.665,1.),vec3f(1.163,.826,1.205),cold);
        let crystal=1.-smoothstep(.008,.08+span,abs(grout-.065));
        c+=vec3f(.093,.054,.235)*crystal*min(1.,.055/span)*(.283+.68*cold)*fine;
        let facet=smoothstep(.612,.698,grain.y+.104*grit);
        emit+=vec3f(.118,.192,.584)*crystal*facet*min(1.,.037/span)*fine;
        spec=.167+.282*facet;
        glossy=46.;
      }
    }
    if(id==27u){
      // Skew the fine grain into short blades. Fade the strokes as the
      // pixel footprint grows, keeping broad swathes visible from above.
      let grass=mask(mapping,vec2f(.71,.445),vec2f(grit*.019,strokes.r*.061));
      let tips=smoothstep(.514,.722,.21*grass.a+.47*grass.g+.32*grass.b+.21*rough);
      let swathe=smoothstep(.349,.695,grain.r+grit*.339);
      let seed=smoothstep(.644,.719,grass.g+.26*rough);
      let lean=mat2x2f(.86,-.51,.51,.86);
      let blades=mask(Mapping(lean*mapping.p,lean*mapping.dx,lean*mapping.dy),
        vec2f(.061,.32),vec2f(grain.r,strokes.g)*.043);
      let strand=(blades.b-.5)*(1.-smoothstep(.012,.065,extent));
      c*=mix(vec3f(.63,.82,.862),vec3f(1.169,1.077,.765),swathe);
      c*=.917+fine*(.367*tips+.151*seed)+grit*.247+strand*.64;
      n=normalize(n+vec3f(strand,0.,-strand)*.29);
      c+=vec3f(.086,.061,.014)*tips*seed*fine;
      spec=.031;
    }
  } else if(id==31u){
    // Sample the ripples along two skewed currents. Warp each short crest
    // with broad eddies, so the repeating mask never reads as a grid.
    let skew=mat2x2f(1.,-.166,.275,1.);
    let current=Mapping(skew*world.xz,skew*dx.xz,skew*dy.xz);
    let flow=mask(current,vec2f(.079,.137),-vec2f(.017,.041)*t);
    let wave=mask(swapAxes(current),vec2f(.232,.058),.116*flow.rg+vec2f(.064,.012)*t);
    let ripple=wave.g*.46+flow.r*.54;
    n=normalize(vec3f((flow.y-.5)*.49,1.,(wave.y-.5)*.87));
    let shine=pow(max(0.,dot(n,normalize(u.sun.xyz+eye))),248.);
    let reflection=mix(u.zenith.rgb,u.horizon.rgb,sqrt(max(0.,eye.y)))*.444;
    let glint=smoothstep(.617,.724,ripple);
    let gleam=mask(floorUV,vec2f(.102,.387),wave.rg*.114-vec2f(.017,.106)*t);
    let wavefront=world.z*10.105+world.x*1.564-t*2.347+flow.x*11.06+wave.x*2.31;
    let resolved=1.-smoothstep(.029,.136,length(footprint));
    let crest=smoothstep(.694,.978,sin(wavefront))*smoothstep(.484,.678,gleam.y)*resolved;
    let sparkle=smoothstep(.553,.715,gleam.y)*smoothstep(.674,.826,wave.y)*resolved;
    let shade=visibility(f.shadow,viewNorm);
    c=mix(albedo*(.638+.657*ripple),reflection,.094+rim*.46);
    c+=vec3f(.296,.687,.748)*(glint+.264*crest)+u.sunlight.xyz*(shine+.493*sparkle);
    c*=.517+.491*shade;
    let surface=fog(f.p,eye,dist,c);
    let marked=fields(surface,terrain,f.p,n,dist);
    let accent=smoothstep(.24,.56,length(marked-surface));
    return vec4f(mix(marked,marked*1.456+vec3f(.122,.083,.013),accent),-dep);
  } else if(id==45u){
    // Follow the outside of an overshot wheel. In the wheel's local
    // frame Z is the width and X+Y decreases along the falling sheet.
    let stream=Mapping(vec2f(f.original.z,f.original.y+f.original.x),
      vec2f(bindX.z,bindX.y+bindX.x),vec2f(bindY.z,bindY.y+bindY.x));
    let flow=mask(stream,vec2f(.712,.11),vec2f(0.,t*.269));
    let fine=mask(stream,vec2f(2.26,.251),vec2f(flow.x*.052,t*.724));
    let foam=smoothstep(.553,.728,flow.y*.572+fine.r*.428);
    let shine=smoothstep(.683,.857,fine.g)*(.178+.74*rim);
    c=mix(c*(.66+.715*flow.g),vec3f(.583,.898,1.),foam);
    emit=c*.296+vec3f(.68,1.,1.)*shine;
    spec=.382;
    glossy=68.;
  } else if(id==10u||id==19u){
    let bands=mask(floorUV,vec2f(.05,.125),vec2f(.02,-.015)*t);
    let wave=bands.y*.4+.6*mask(swapAxes(floorUV),vec2f(.14),vec2f(.02,.012)*t).x;
    if(id==19u){
      emit=vec3f(1.7,.26,.02)*smoothstep(.34,.61,wave)*1.6;
      c*=.21;
    }else{
      c=mix(c,u.horizon.rgb,clamp(.05+.56*rim+.27*wave,0.,.9));
      c+=vec3f(.4,.69,.76)*smoothstep(.65,.7,wave);
      spec=.9;
    }
  } else if(id==43u || id==44u) {
    // A long board crossing an east-west span has its grain along Z.
    // Perturb the fibers with the same tileable masks as the stain.
    var plank=Mapping(select(f.p.xz,f.original.xz,terrain),
      select(dx.xz,bindX.xz,terrain),select(dy.xz,bindY.xz,terrain));
    if(id==44u){plank=swapAxes(plank);}
    let warp=mask(plank,vec2f(.136,.514),vec2f(0.));
    let fibers=mask(plank,vec2f(.17,.752),vec2f(0.,.094*warp.r+.029*warp.g));
    let resolve=1.-smoothstep(.014,.081,length(max(abs(plank.dx),abs(plank.dy))));
    let scratch=smoothstep(.625,.835,fibers.a);
    c*=.63+.706*warp.r+resolve*((fibers.a-.5)*.49+scratch*.093);
    c=mix(c,c*vec3f(.67,.688,.74),smoothstep(.53,.69,warp.g)*.42);
    spec=.051+resolve*.041*scratch;
    glossy=41.;
    if(u32(u.fieldCount.w)==quayside && n.y>.61){
      let wet=smoothstep(.406,.622,grain.x+.128*rough);
      let sheen=(wet*.851+.149)*(.747+.439*warp.g);
      let reflected=mix(u.horizon.rgb,u.zenith.rgb,ndv);
      c*=mix(vec3f(1.),vec3f(.452,.621,.772),wet);
      emit+=reflected*sheen*(.054+.229*rim);
      spec+=sheen*.43;
      glossy=67.;
    }
  } else if(id==11u){
    c*=1.+textureFade*((strokes.w-.5)*.47+rough*.45);
    c*=.81+grain.r*.36;
  }
  if(material==40u){
    // Measure coverage of the thin joints in metres. A subpixel groove
    // loses contrast as its footprint widens instead of flashing black.
    let radius=length(f.p.xz);
    let radial=radius/(7.573*.966/8.);
    let row=min(7.,floor(radial));
    let division=9.*(1.+row);
    let angle=atan2(f.p.x,f.p.z+.00001)/6.283185307;
    let turn=fract(angle+.5*(row-2.*floor(row*.5))/division)*division;
    let sector=6.283185307*radius/division;
    let tangent=(.5-abs(fract(turn)-.5))*sector;
    let course=(.5-abs(fract(radial)-.5))*.914;
    let gap=min(course,tangent);
    let span=clamp(.56*length(footprint),.005,.148);
    let valley=1.-smoothstep(.0,span+.007,gap);
    let idstone=fract(sin(dot(vec2f(floor(turn),row),vec2f(48.812,6.177)))*516.814);
    c*=mix(1.,.876+.243*idstone,smoothstep(.047,.432,radius));
    c*=1.-.415*valley*min(1.,.013/span);
    // The north carpet and the plaza share an eight-point compass rose.
    // Evaluate the lapis and brass inlay on the same stone as the joints
    // so distant trim cannot flicker against an overlapping floor.
    let sectorAngle=(fract(angle*8.+.5)-.5)*.785398;
    let arm=vec2f(cos(sectorAngle),sin(sectorAngle))*radius;
    let petal=abs(arm.y)+max(.383*(arm.x-5.017),.631*(2.08-arm.x));
    let border=max(5.43-radius,radius-6.658);
    let lapis=min(petal,border);
    let enamel=1.-smoothstep(-span,span,lapis);
    let blue=mix(vec3f(.107,.273,.454),vec3f(.143,.427,.537),smoothstep(-span,span,arm.y));
    c=mix(c,c*blue,enamel*.887);
    let ring=abs(vec3f(radius)-vec3f(2.218,5.272,6.821));
    let distance=min(abs(lapis),min(ring.x,min(ring.y,ring.z)));
    let rule=(1.-smoothstep(.013-span,.027+span,distance))*min(1.,.042/span);
    c=mix(c,vec3f(.733,.418,.124),rule);
    spec+=.12*rule;
  }
${wetGround}  let raw=dot(n,u.sun.xyz);
  let lit=max(0.,raw);
  let diff=smoothstep(-.19,.84,raw)*.34+lit*.66;
  let shade=visibility(f.shadow,viewNorm);
  let direct=u.sunlight.rgb*shade*u.sun.w;
  let bounce=mix(vec3f(.7,.44,.41),vec3f(.94,1.,1.13),n.y*.5+.5);
  let indirect=u.ambient.rgb*bounce*(.71+.24*max(0.,n.y));
  let reflection=reflect(-eye,n);
  let refl=mix(.1,1.,smoothstep(-.4,.61,reflection.y));
  let glint=pow(max(.00001,dot(n,normalize(u.sun.xyz+eye))),glossy)*spec;
  let specColor=mix(vec3f(1.),base,metal);
  let line=smoothstep(.06,.32,reflection.y)*(1.-smoothstep(.37,.65,reflection.y));
  let softbox=pow(max(0.,dot(reflection,normalize(-u.fwd.xyz+u.up.xyz*.43+u.right.xyz*.81))),29.);
  let steelSky=u.horizon.rgb*(.25+.46*line)+mix(u.ambient.xyz,u.sunlight.rgb,.37)*(.18+.21*line);
  var specular=(glint*direct+metal*(steelSky*refl+rim*.46+softbox*.59))*specColor;
  var irradiance=diff*direct+indirect;
  if(id==9u){
    // A broad warm penumbra softens cast shadows from brows and hair.
    let wrap=smoothstep(-.52,.88,raw);
    let scatter=vec3f(.331,.154,.122)*max(.0,.74-raw);
    irradiance=indirect+scatter+u.sunlight.rgb*u.sun.w*mix(diff,wrap,.49)*(.22+.78*shade);
    irradiance+=vec3f(.097,.066,.071)*ndv;
  }else if(id==51u){
    specular+=vec3f(.65,.82,1.)*(.44*softbox+.073*rim);
  }else if(id==54u){
    specular+=base*(.29*line+.33*softbox+.16*rim);
  }
  if(id==46u){
    // Backlit sailcloth admits a warm diffuse glow through its thin weave.
    irradiance+=u.sunlight.xyz*vec3f(.83,.74,.62)*(.23+.44*max(0.,-raw));
  }
  if(id==7u||id==26u){
    irradiance+=u.sunlight.xyz*shade*.36*max(0.,-raw);
  }
  var local=vec3f(0.);
  for(var i=0u;i<u32(u.fwd.w);i++){
    let source=u.lights[i];
    let d=source.position.xyz-f.p;
    let q=1.-dot(d,d)*source.position.w;
    if(q>0.){
      let dir=normalize(d);
      let power=source.energy.rgb*q*q;
      local+=power*(max(0.,dot(n,dir))*.89+.11);
      specular+=power*pow(max(0.,dot(n,normalize(dir+eye))),glossy*.54)*spec*.86*specColor;
    }
  }
  // Keep a bright silhouette on heroes, hair and foliage. Diffuse paving
  // and roofs should retain their pigment at grazing angles.
  let stone=id==8u||id==15u||id==16u||id==20u||id==27u||id==29u||id==30u||id==43u||id==44u;
  let rimColor=rim*select(1.,.147,stone)*(.15+.48*max(0.,n.y)+.41*max(0.,dot(-eye,u.sun.xyz)))*u.horizon.rgb;
  var result=c*(irradiance*(1.-metal*.38)+local)+specular+emit+rimColor*(.24+.56*base);
  if(preview){
    let inlay=smoothstep(.82,.98,cos(f.p.y*36.));
    let contour=.18+rim*.81+inlay*.129;
    result=mix(result*.89,f.tint.rgb*f.tint.rgb*1.52,min(.955,contour));
  }else if(f.tint.a>1.){
    let impact=clamp(f.tint.a-1.,0.,.584);
    result=result*(1.+1.78*impact)+vec3f(1.78,.642,.217)*impact*(.126+.964*rim);
  }
  if(!dissolving && f.tint.a<1. && any(f.tint.rgb<vec3f(.975))){
    let height=.086*sin(f.p.y*62.-t*7.1);
    let outline=f.tint.rgb*(.791+rim*.887+height);
    result=mix(result,outline,.36+rim*.449);
  }
  return vec4f(fields(fog(f.p,eye,dist,result+fringe),terrain,f.p,n,dist),alphaOut);
}
`;
export const skySource =
  globals +
  fullscreen +
  /* wgsl */ `
@group(0) @binding(1) var brush:texture_2d<f32>;
@group(0) @binding(2) var wrap:sampler;
fn rand(p:vec2f) -> f32 {
 let f=fract(vec3f(p.xyx)*.1031);
 let q=f+dot(f,f.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
@fragment fn fragmentMain(f:Full)->@location(0) vec4f {
 let uv=f.uv*2.-1.;
 let ray=normalize(u.fwd.xyz+u.right.xyz*u.right.w*uv.x-u.up.xyz*u.up.w*uv.y);
 let height=max(0.,ray.y);
 let y=pow(height,.321);
 let sky=mix(u.horizon.rgb,u.zenith.rgb,y);
 let sun=max(0.,dot(ray,u.sun.xyz));
 var cloudUv=ray.xz/(height+.12)*vec2f(.14,.21);
 cloudUv.x+=u.eye.w*.0016;
 let cloud=textureSampleLevel(brush,wrap,cloudUv,0.);
 let detail=textureSampleLevel(brush,wrap,cloudUv*2.62+u.eye.w*.0011,0.).x;
 let strength=.744*cloud.x+.19*detail+.158*cloud.y;
 let cover=smoothstep(.485,.557,strength)*smoothstep(.0,.158,height)*u.mist.w;
 // Light the cloud bank from the sunward edge. The offset is measured
 // on the same moving layer to keep the highlights attached as it drifts.
 let offset=u.sun.xz*vec2f(.041,.062)-ray.xz*.029;
 let occluder=textureSampleLevel(brush,wrap,cloudUv+offset,0.);
 let through=1.-smoothstep(.428,.619,occluder.r*.694+occluder.g*.306);
 let silver=1.-smoothstep(.519,.632,strength);
 let light=.17+.83*sun*sun;
 let shade=mix(u.horizon.rgb,u.zenith.rgb,.47)*(.582+.35*detail+.239*through);
 let vapor=shade*(.966+silver*.233)+u.sunlight.rgb*u.sun.w*
     (.063+.237*through+(.08+.216*through+.38*light)*silver);
 var col=mix(sky,vapor,cover);
 let realm=u32(u.fieldCount.w);
 let rift=realm==${Paving.amethyst}u;
 if(realm==${Paving.astrolabe}u || rift){
   // Folded curtains of light. Sample on the viewing sphere, so there is
   // no texture seam crossing north or the camera's zenith.
   let scroll=u.eye.w*.0041;
   let fold=textureSampleLevel(brush,wrap,ray.xz*.431+scroll,0.);
   let wave=textureSampleLevel(brush,wrap,ray.xz*1.43+fold.y*.081+scroll,0.);
   let altitude=height-.235-.062*sin(ray.x*5.2+ray.z)+.094*cos(ray.z*11.3);
   let ribbon=altitude+(fold.r-.5)*.51+(wave.g-.5)*.166;
   let aurora=exp(-abs(ribbon)*13.)*.281+exp(-abs(ribbon-.093)*6.37)*.246;
   let azure=select(vec3f(.019,.654,.81), vec3f(.053,.737,1.236),rift);
   let rose=select(vec3f(.37,.121,.786), vec3f(1.09,.063,.831),rift);
   let iridescence=mix(azure,rose,smoothstep(.103,.316,ribbon+.328*(wave.g-.51)));
   let density=smoothstep(.364,.587,fold.r+.321*wave.g-.142);
   col+=iridescence*aurora*(.211+.767*density)*smoothstep(.0,.198,height);
 }
 let lunar=u.presentation.w;
 if(lunar>0.&&ray.z>.42){
  // The lunar disc, its ridges and cloud bands use the actual viewing ray.
  let dir=normalize(vec3f(u.presentation.yz,1.));
  let local=(ray-dir)/lunar;
  let r=length(local);
  let edge=1.-smoothstep(.974,1.005,r);
  let q=local.xy;
  let terrain=textureSampleLevel(brush,wrap,q*vec2f(.233,.166)+vec2f(.196,.299),0.);
  let lunarSurface=.28*terrain.y+.442*terrain.x+.24*textureSampleLevel(brush,wrap,q*.414,0.).x;
  let ice=vec3f(.539,.779,.971);
  let ring=exp(-r*r*.143)*.289+exp(-r*r*.872)*.523;
  let halo=pow(max(.0,1.-abs(r-1.144)),11.)*.066;
  col+=ice*(ring+halo)*(1.-cover*.572);
  let veil=1.-cover*.733;
  let shade=clamp(.918-.074*q.y-.186*q.x+.488*(lunarSurface-.512),.487,1.123);
  let moon=mix(vec3f(.827,1.327,1.642),vec3f(1.584,1.844,1.953),smoothstep(.328,.643,lunarSurface))*shade;
  col=mix(col,moon,edge*veil);
  col+=cover*ice*exp(-r*.487)*.396;
  let stars=ray.xy/ray.z*vec2f(74.,49.);
  let flicker=rand(floor(stars));
  let delta=abs(fract(stars)-.5);
  let star=exp(-dot(delta,delta)*318.)+1.173*exp(-min(delta.x,delta.y)*126.-max(delta.x,delta.y)*18.);
  col+=(.753+.34*sin(6.283185*flicker+u.eye.w*1.363))*star*smoothstep(.91,.982,flicker)*ice*(1.-edge)*(1.-cover);
 }
 let p=ray.xy/(abs(ray.z)+.68)*196.;
 let spark=smoothstep(.989,.997,rand(floor(p)))*(1.-smoothstep(.03,.25,length(fract(p)-.5)));
 col+=u.zenith.w*spark*(1.-cover)*smoothstep(.02,.25,height)*(.7+.4*cos(u.eye.w*2.+p.x));
 let disc=smoothstep(.9983,.9989,select(sun,roundSun(ray),u.fieldCount.z>.5));
 if(u.fieldCount.z>.5){
  let aureole=.128*pow(sun,8.)+.294*pow(sun,180.)+.221*pow(sun,548.);
  col+=vec3f(1.671,.767,.217)*aureole*(1.-cover*.616);
  col=mix(col,vec3f(2.262,.998,.212)+pow(sun,1003.)*vec3f(.36,.131,.117),disc);
 }else{
  let flare=pow(sun,8.)*.29+pow(sun,200.)*.58+disc*1.54;
  col+=flare*u.sunlight.rgb*(1.-cover*.68)*u.sun.w;
 }
 return vec4f(col,512.);
}
`;
const sample = /* wgsl */ `
@group(0) @binding(1) var screen:texture_2d<f32>;
@group(0) @binding(2) var filterScreen:sampler;
fn tap(p:vec2f) -> vec4f {
  let raw=textureSampleLevel(screen,filterScreen,p,0.);
  return vec4f(raw.rgb,abs(raw.a));
}
`;
export const bloomSource =
  globals +
  fullscreen +
  sample +
  /* wgsl */ `
@group(0) @binding(3) var sunDepth:texture_depth_2d;
@group(0) @binding(4) var checker:sampler_comparison;
// Integrate only the illuminated air between the eye and the first visible
// surface. The lower resolution highlights pass diffuses the samples into a
// soft shaft. Occluders include flags, tree branches and animated characters.
fn air(f:Full)->f32 {
 let density=u.fieldCount.y;
 if(density<.001){return 0.;}
 let screenRay=f.uv*2.-1.;
 let ray=u.fwd.xyz+u.right.xyz*u.right.w*screenRay.x-u.up.xyz*u.up.w*screenRay.y;
 let lengthRay=min(31.,tap(f.uv).a);
 let incidence=max(0.,dot(normalize(ray),u.sun.xyz));
 let power=(.076+.924*pow(incidence,4.1))*density;
 if(power<.009){return 0.;}
 let stride=ray*(lengthRay/14.);
 let offset=fract(52.982*fract(dot(f.position.xy,vec2f(.06711056,.00583715))));
 let start=u.eye.xyz+stride*offset;
 var light=0.;
 for (var i=0;i<14;i++){
   let p=start+stride*f32(i);
   let q=shadowPosition(p);
   let edge=smoothstep(.84,1.,max(abs(q.x),abs(q.y)));
   let view=textureSampleCompareLevel(sunDepth,checker,q.xy*vec2f(.5,-.5)+.5,q.z);
   let ground=1.-smoothstep(2.4,8.9,p.y);
   light+=ground*(1.-edge)*view;
 }
 return power*light*lengthRay/434.;
}
@fragment fn fragmentMain(f:Full)->@location(0) vec4f {
 let texel=1./vec2f(textureDimensions(screen));
 var value=vec3f(0.);
 for(var j=-1;j<2;j++){
  for(var i=-1;i<2;i++){
   let c=tap(f.uv+vec2f(f32(i),f32(j))*texel*1.66).rgb;
   value+=max(c-vec3f(.81),vec3f(0.));
  }
 }
 return vec4f(value/9.,air(f));
}
`;
export const postSource =
  globals +
  fullscreen +
  sample +
  /* wgsl */ `
@group(0) @binding(3) var bloom:texture_2d<f32>;
fn glow(uv:vec2f)->vec3f{return textureSampleLevel(bloom,filterScreen,uv,0.).rgb;}
fn reflectionColor(q:vec2f,depth:f32,base:vec3f)->vec3f {
 let uv=q*2.-1.;
 let ray=u.fwd.xyz+u.right.xyz*u.right.w*uv.x-u.up.xyz*u.up.w*uv.y;
 let origin=u.eye.xyz+ray*depth;
 let ripple=vec2f(sin(origin.x*5.2+origin.z*1.84+u.eye.w*2.831),
    sin(origin.z*9.144+origin.x*1.46-u.eye.w*3.13));
 let n=normalize(vec3f(.013*ripple.x,1.,.026*ripple.y));
 let v=reflect(normalize(ray),n);
 let strength=.21+.38*pow(max(0.,1.-abs(n.y*normalize(ray).y)),2.);
 var distance=.18;
 let size=vec2f(textureDimensions(screen));
 for(var i=0;i<20;i++){
  distance=distance*1.234+.079;
  let p=u.camera*vec4f(origin+v*distance,1.);
  if(p.w<.04){break;}
  let pixel=p.xy/p.w*vec2f(.5,-.5)+.5;
  let edge=min(pixel,1.-pixel);
  if(min(edge.x,edge.y)<.01){break;}
  // Alpha is signed depth. Bilinear depth at the water's edge can invent
  // a shallow hit between a negative water texel and a distant wall.
  let z=textureLoad(screen,vec2i(pixel*size),0).a;
  let delta=p.w-z;
  let thickness=.628+.267*distance;
  if(z>.05 && delta>0. && delta<thickness){
   let fade=smoothstep(.01,.08,min(edge.x,edge.y));
   let contact=1.-smoothstep(.72,1.,delta/thickness);
   let reflected=textureSampleLevel(screen,filterScreen,pixel,0.).rgb;
   return mix(base,reflected*vec3f(.67,.89,.92),strength*fade*contact);
  }
 }
 return base;
}
fn ao(a:f32,b:f32,depth:f32)->f32 {
 let edge=max(0.,depth-a)+max(0.,depth-b);
 let rise=max(.0,2.*depth-a-b);
 let radius=.36+.014*depth;
 return smoothstep(.003,.071,rise)*(1.-smoothstep(radius*.52,radius,edge));
}
fn occlude(delta:f32,scale:f32)->f32 {
 return smoothstep(.003,.036,delta)*(1.-smoothstep(.039,scale,delta));
}
@fragment fn fragmentMain(f:Full)->@location(0) vec4f {
 let q=f.uv;
 let texel=1./vec2f(textureDimensions(screen));
 let dx=vec2f(texel.x,0.);
 let dy=vec2f(0.,texel.y);
 let center=tap(q);
 var c=center.rgb;
 let low=u.binormal.w>.5;
 let depth=center.a;
 if(!low){
  let raw=textureLoad(screen,vec2i(f.position.xy),0);
  if(raw.a<0.){c=reflectionColor(q,-raw.a,c);}
  let a=tap(q-dx);
  let b=tap(q+dx);
  let l=tap(q-dy);
  let r=tap(q+dy);
  // Preserve the resolved outline. Only soften an isolated, high-contrast
  // specular outlier, and never replace the water reflection with ground.
  let average=(a.rgb+b.rgb+l.rgb+r.rgb)*.25;
  let highest=max(max(a.rgb,b.rgb),max(l.rgb,r.rgb));
  let sparkle=length(max(c-highest,vec3f(0.)));
  if(raw.a>0.){
   c=mix(c,average,smoothstep(.26,1.12,sparkle)*.32);
   // Restore modest local contrast within the resolved neighbourhood.
   // Bound each channel to avoid halos along the sky and glowing edges.
   let lowest=min(min(a.rgb,b.rgb),min(l.rgb,r.rgb));
   let contrast=dot(highest-lowest,vec3f(.24,.68,.08));
   let gain=.43*(1.-smoothstep(.12,.58,contrast));
   c=clamp(c+(c-average)*gain,min(lowest,c),max(highest,c));
  }
  // Cavity occlusion is zero once the range fade reaches 22 m.
  // Avoid ten extra texture samples on the distant landscape and sky.
  if(depth<22.){
   let crease=max(ao(a.a,b.a,depth),ao(l.a,r.a,depth));
   let span=clamp(49./max(1.,depth),2.,23.);
   var cavity=0.;
   for(var i=0;i<5;i++){
     let phi=f32(i)*.6283185;
     let delta=vec2f(cos(phi),sin(phi))*texel*span*(.43+.139*f32(i));
     let z1=tap(q-delta).a;
     let z2=tap(q+delta).a;
     let scale=.129+.014*depth;
     cavity+=ao(z1,z2,depth)*.45+.32*(occlude(depth-z1,scale)+occlude(depth-z2,scale));
   }
   let rim=step(.24,depth-min(min(a.a,b.a),min(l.a,r.a)));
   let fade=1.-smoothstep(8.,22.,depth);
   c*=max(.344,1.-fade*(.135*crease+.132*cavity+.106*rim));
  }
  let focus=-u.binormal.w;
  if(focus>0.){
   // Gather a soft-focus background and reject samples on the sharp subject.
   let isCamp=u.passage.w>0.;
   let aperture=smoothstep(focus+1.4,focus+8.,depth)*select(1.,.382,isCamp);
   if(aperture>.05){
    var sum=c;
    var weight=1.;
    let sweep=sin(3.14159265*u.passage.x);
    let reach=vec2f(1.,u.right.w/u.up.w)*.003*aperture+vec2f(.005*sweep,0.);
    for(var i=1;i<=12;i++){
      let phi=f32(i)*2.399963;
      let d=vec2f(cos(phi),sin(phi))*reach*sqrt(f32(i)*.0833);
      let value=tap(q+d);
      let alpha=smoothstep(focus+.92,focus+2.35,value.a);
      sum+=value.rgb*alpha;
      weight+=alpha;
    }
    c=mix(c,sum/weight,max(.9*aperture,.68*sweep));
   }
   c*=1.-smoothstep(focus+1.63,focus+5.,depth)*select(.31,.206,isCamp);
  }
 }
 let g0=glow(q);
 if(u.fieldCount.y>.0){
  var air=0.;
  for(var i=0;i<5;i++){
    let theta=f32(i)*2.399963;
    let delta=vec2f(cos(theta),sin(theta))*texel*(1.+f32(i)*1.37);
    air+=textureSampleLevel(bloom,filterScreen,q+delta,0.).a;
  }
  c+=u.sunlight.xyz*air*.2*smoothstep(.82,6.,depth);
 }
 var light=g0*.3;
 for(var i=0;i<8;i++){
   let rad=f32(i)*2.399963;
   let off=vec2f(cos(rad),sin(rad))*texel*(5.+f32(i)*1.8);
   light+=glow(q+off)*.0875;
 }
 c=(c+light*select(.42,.16,low)*u.sightCount.y)*u.ambient.w;
 let radial=length((q-.5)*1.42);
 c*=1.-.33*smoothstep(.42,1.04,radial);
 let dialogue=u.presentation.x;
 if(dialogue>.001){
  let vignette=smoothstep(.194,.817,length((q-vec2f(.367,.376))*vec2f(1.743,1.)));
  c*=1.-dialogue*(.288*vignette+.391*smoothstep(.514,.759,q.x));
 }
 let luma=dot(c,vec3f(.26,.65,.09));
 c=mix(vec3f(luma),c,1.139);
 c=max(c*1.051-vec3f(.011,.009,.006),vec3f(.004,.003,.008));
 // A gentle shoulder leaves saturated crystal highlights intact.
 let s=c*1.19;
 c=s*(1.+s*.23)/(1.+s*.89);
 c=sqrt(clamp(c,vec3f(.0),vec3f(1.)));
 if(u.fieldCount.z>.5 && depth>430.){
  let uv=q*2.-1.;
  let ray=normalize(u.fwd.xyz+u.right.xyz*u.right.w*uv.x-u.up.xyz*u.up.w*uv.y);
  let sun=roundSun(ray);
  let warmth=smoothstep(.993,.9983,sun);
  c=mix(c,c*vec3f(1.,.927,.745),warmth);
  c=mix(c,mix(vec3f(1.,.709,.239),vec3f(1.,.914,.567),smoothstep(.99835,1.,sun)),smoothstep(.9982,.99868,sun));
 }
 let dither=fract(52.982*(fract(dot(f.position.xy,vec2f(.06711056,.00583715)))));
 return vec4f(c+(dither-.5)/255.,1.);
}
`;
