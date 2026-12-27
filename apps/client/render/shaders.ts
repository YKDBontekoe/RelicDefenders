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
}
@group(0) @binding(0) var<uniform> u: Uniforms;
fn shadowPosition(p:vec3f) -> vec3f {
  let d=p-u.shadow.xyz;
  return vec3f(dot(d,u.tangent.xyz)*u.shadow.w, dot(d,u.binormal.xyz)*u.shadow.w, dot(d,u.sun.xyz)*u.tangent.w+0.5);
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
  let kind=u32(round(v.surface.w*255.));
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
    w+=vec3f(.7,.16,1.)*wave*force;
  }
  if(kind==31u){
    w.y+=.007*sin(w.x*2.7+t*1.76+w.z*1.21)+.006*cos(w.z*3.1+w.x*.87-t*1.5);
  }
  if(kind==32u){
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
  return vec4f(shadowPosition(deform(v,pose(v))),1.);
}
@fragment fn fragmentMain() {}
`;
export const sceneSource =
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
  @location(4) tint:vec4f,
  @location(5) shadow:vec3f,
  @location(6) localNormal:vec3f,
}
@vertex fn vertexMain(v:Vertex) -> Visible {
  let m=pose(v);
  let p=deform(v,m);
  let mat=mat3x3f(m.x.xyz,m.y.xyz,m.z.xyz);
  let len2=m.x.xyz*m.x.xyz+m.y.xyz*m.y.xyz+m.z.xyz*m.z.xyz;
  let n=normalize((v.n/max(len2,vec3f(0.0000001))) *mat);
  return Visible(u.camera*vec4f(p,1.),p,n,v.surface,v.p,m.tint,shadowPosition(p),v.n);
}
fn visibility(uvz:vec3f,d:f32) -> f32{
  let border=smoothstep(.87,.99,max(abs(uvz.x),abs(uvz.y)));
  if(border>=.999 || uvz.z<0. || uvz.z>1.){return 1.;}
  let bias=(.7+2.9*(1.-d))*u.tangent.w/(u.shadow.w*1024.);
  let uv=uvz.xy*vec2f(.5,-.5)+.5;
  let z=uvz.z+bias;
  if(u.binormal.w>.5){return mix(textureSampleCompareLevel(shadows,checker,uv,z),1.,border);}
  let s=1./vec2f(textureDimensions(shadows));
  var a=textureSampleCompareLevel(shadows,checker,uv+vec2f(-.7,-.3)*s,z);
  a+=textureSampleCompareLevel(shadows,checker,uv+vec2f(.3,-.7)*s,z);
  a+=textureSampleCompareLevel(shadows,checker,uv+vec2f(.7,.3)*s,z);
  a+=textureSampleCompareLevel(shadows,checker,uv+vec2f(-.3,.7)*s,z);
  return mix(a*.25,1.,border);
}
fn projection(p:vec3f,n:vec3f)->vec2f {
  let a=abs(n);
  if(a.y>=max(a.x,a.z)){return p.xz;}
  return select(p.xy,p.zy,a.x>=a.z);
}
fn paint(p:vec3f,n:vec3f)->vec4f {
  // Local triplanar projection is independent of actor motion and avoids a
  // diagonal stretch on sleeves, shoulders and perpendicular wall faces.
  let f=n*n;
  let a=f*f*f;
  let k=a/max(.00001,a.x+a.y+a.z);
  return textureSampleLevel(brush,wrap,p.xy,0.)*k.z+
    textureSampleLevel(brush,wrap,p.xz,0.)*k.y+
    textureSampleLevel(brush,wrap,p.zy,0.)*k.x;
}
fn luminance(c:vec3f)->f32 {return dot(c,vec3f(.24,.68,.08));}
fn fog(p:vec3f,eye:vec3f,d:f32,c:vec3f)->vec3f {
  let amount=max(0.,d-u.sunlight.w)*u.horizon.w;
  let factor=exp(-amount*(1.+.055*max(0.,-p.y)));
  let color=mix(u.mist.rgb,u.horizon.rgb,smoothstep(.11,.78,-eye.y)*.65);
  var haze=pow(max(0.,dot(-eye,u.sun.xyz)),8.)*.24*u.sun.w;
  var mist=color+haze*u.sunlight.rgb;
  if(u.presentation.w>0.){
    let cone=max(0.,dot(-eye,normalize(vec3f(u.presentation.yz,1.))));
    let frost=pow(cone,32.)*.158+pow(cone,94.)*.174;
    let low=1.-smoothstep(-2.,7.,p.y);
    mist=color+u.sunlight.rgb*(.034+frost*(.15+.62*low));
  }
  return mix(mist,c,factor);
}
@fragment fn fragmentMain(f:Visible) -> @location(0) vec4f {
  let material=u32(round(f.surface.a*255.));
  let id=select(material,select(1u,12u,material==36u),material==35u||material==36u);
  let eye=normalize(u.eye.xyz-f.p);
  let dist=length(u.eye.xyz-f.p);
  let dep=1./f.clip.w;
  let viewNorm=normalize(f.n);
  var n=select(-viewNorm,viewNorm,dot(eye,viewNorm)>0.);
  let ndv=max(.0,dot(n,eye));
  let rim=(1.-ndv)*(1.-ndv);
  let t=u.eye.w;
  let base=f.surface.rgb*f.tint.rgb;
  var albedo=base*base;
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
  if(id==18u){return vec4f(albedo,dep);}
  if(id==32u){
    let y=clamp(f.original.y,0.,1.);
    let plume=textureSampleLevel(brush,wrap,f.p.xy*vec2f(2.2,1.17)-vec2f(.153,.922)*t,0.);
    let h=clamp(y*.98+.38*(plume.x-.5)+.28*(plume.y-.5)+.19*(1.-ndv),0.,1.);
    let orange=mix(vec3f(3.393,2.104,.219),vec3f(2.882,.412,.016),smoothstep(.064,.634,h));
    let color=mix(orange,vec3f(.887,.023,.011),smoothstep(.576,.97,h));
    let opacity=f.tint.a*(1.-smoothstep(.702,1.,h))*(.219+.781*ndv);
    return vec4f(color*albedo,opacity);
  }
  if(id==33u){
    let r=length(f.original.xz);
    let mist=textureSampleLevel(brush,wrap,f.original.xz*.281+f.p.xz*.413-vec2f(.019,.087)*t,0.);
    let density=smoothstep(.329,.682,.563*mist.x+.437*mist.y);
    return vec4f(albedo,f.tint.a*density*(1.-smoothstep(.17,1.,r)));
  }
  if(id==34u){
    let light=2.86+.446*sin(1.472*t+4.11*f.p.x+2.6*f.p.y);
    return vec4f(fog(f.p,eye,dist,albedo*light),dep);
  }
  if(id==4u||id==5u||id==17u){
    let k=select(2.2,5.2,id==5u||id==17u);
    let value=fog(f.p,eye,dist,albedo*k+.06);
    return vec4f(value,select(dep,f.tint.a,f.tint.a<1.));
  }
  if(id==13u || id==21u){
    let tone=mix(.72,1.1,n.y*.5+.5)+max(0.,dot(n,u.sun.xyz))*.5;
    return vec4f(fog(f.p,eye,dist,albedo*tone),dep);
  }
  let world=f.p;
  if(id==28u){
    let brushA=textureSampleLevel(brush,wrap,world.xz*.08+vec2f(.012,.017)*t,0.);
    let wave=textureSampleLevel(brush,wrap,world.xz*vec2f(.145,.26)+brushA.yy*.103-vec2f(.011,.026)*t,0.);
    let coast=1.-smoothstep(5.4,11.,length(world.xz));
    let foam=smoothstep(.625,.69,.52*brushA.g+.48*wave.x);
    let spark=.63*smoothstep(.542,.727,wave.x)*smoothstep(.835,.947,wave.w);
    let deep=albedo*(.51+.64*wave.y);
    let color=mix(deep,vec3f(.024,.219,.258),coast*(.25+.84*brushA.r));
    return vec4f(color+vec3f(.156,.425,.497)*(foam+spark),dep);
  }
  let actorSurface=id==1u||id==2u||id==3u||id==9u||id==11u||id==12u;
  let localUv=projection(f.original,f.localNormal);
  let samplePos=select(world,f.original*11.,actorSurface);
  let normal=select(n,f.localNormal,actorSurface);
  let coord=projection(samplePos,normal);
  var grain=textureSampleLevel(brush,wrap,coord*.079,0.);
  var strokes=textureSampleLevel(brush,wrap,coord*.25,0.);
  if(actorSurface){
    grain=paint(samplePos*.079,normal);
    strokes=paint(samplePos*.25,normal);
  }
  let textureFade=select(1.-smoothstep(8.,45.,dist),1.-smoothstep(2.6,10.2,dist),actorSurface);
  let rough=grain.y*.55+strokes.z*.45-.5;
  var metal=0.;
  var spec=.06;
  var glossy=18.;
  var emit=vec3f(0.);
  var c=albedo;
  if(id==1u||id==14u){
    let weave=textureSampleLevel(brush,wrap,coord.yx*vec2f(.37,.2),0.);
    c*=1.+textureFade*((strokes.w*weave.w-.25)*.37+rough*.25);
    c*=.93+grain.r*.13;
    spec=.037;
  } else if(id==12u){
    let thread=textureSampleLevel(brush,wrap,localUv.yx*vec2f(.96,4.),0.).w;
    c*=1.+textureFade*((thread-.5)*.34+rough*.14);
    spec=.117;
    glossy=32.;
    c+=vec3f(.051,.031,.029)*pow(1.-ndv,2.);
  } else if(id==9u){
    c*=1.+textureFade*rough*.074;
    spec=.077;
    glossy=24.;
  } else if(id==2u||id==3u){
    metal=select(.69,.86,id==3u);
    spec=select(1.25,1.86,id==3u);
    glossy=mix(48.,129.,strokes.y);
    let patina=paint(f.original*1.72,f.localNormal);
    let wear=smoothstep(.517,.64,.54*patina.r+.31*strokes.g+.13*strokes.w);
    c*=.88+.264*grain.r+textureFade*((strokes.w-.5)*.23+rough*.21);
    c=mix(c,c*.64+.079,wear*.87);
    n=normalize(n+vec3f(rough,patina.y-.5,strokes.g-.5)*textureFade*.095);
  } else if(id==6u){
    metal=.52;
    spec=1.6;
    glossy=68.;
    emit=albedo*(.75+rim*.98+sin(t*2.+f.p.y*3.)*.28);
    c*=1.13;
  } else if(id==7u||id==26u){
    c*=.81+grain.r*.42;
    spec=.035;
  } else if(id==8u||id==15u||id==16u||id==20u||id==27u||id==29u||id==30u){
    let v=grain.x*.62+strokes.y*.38;
    c*=(.73+.54*v+textureFade*rough*.28);
    let edge=smoothstep(.54,.65,grain.y+rough*.25);
    c=mix(c,c*1.17,edge);
    if(id==20u){c+=vec3f(.18)*smoothstep(.95,.99,strokes.b)*textureFade;}
    if(id==15u||id==30u||id==29u){
      let wall=id==30u;
      let rimStone=id==29u;
      // The centre of a stone on one face lines up with its neighbour.
      // Coursing is always horizontal on vertical walls. Horizontal faces
      // share one world-space lattice across every branch of the path.
      let unitSize=select(vec2f(.91,.635),vec2f(1.158,.587),wall);
      let pitch=select(unitSize,vec2f(.548,.548),rimStone);
      let uv=select(world.xz,coord,wall)/pitch;
      let key=uv+vec2f(floor(uv.y)*select(.5,0.,rimStone),0.);
      let cell=fract(key);
      let margin=min(cell,1.-cell)*pitch;
      let corner=.028;
      let seam=select(corner,corner-length(max(vec2f(corner)-margin,vec2f(0.))),max(margin.x,margin.y)<corner);
      let grout=select(min(margin.x,margin.y),seam,max(margin.x,margin.y)<corner)+rough*.024;
      let soften=min(.036,.00072*dist);
      let joint=smoothstep(.002-soften,.015+soften,grout);
      let wear=smoothstep(.006,.019+soften,grout)*(1.-smoothstep(.021,.048,grout));
      let stone=fract(sin(dot(floor(key),vec2f(4.53,7.37)))*6443.);
      let k=select(.679,.523,wall);
      c*=mix(k,1.,joint)+wear*.12;
      c*=.886+stone*.185;
      c=mix(c,c*vec3f(.64,.733,.649),smoothstep(.467,.636,strokes.r+rough*.13)*.542);
    }
    if(id==27u){
      let grass=textureSampleLevel(brush,wrap,world.xz*.323+rough*.037,0.);
      let blades=max(0.,rough+grass.b-.43);
      let weeds=smoothstep(.536,.612,grass.y+rough*.082);
      c*=1.+textureFade*(blades*.33+weeds*.116);
      c=mix(c,c*vec3f(.48,.72,.697),smoothstep(.49,.632,grain.x+strokes.y*.115)*.729);
    }
  } else if(id==31u){
    let flow=textureSampleLevel(brush,wrap,world.xz*vec2f(.089,.16)-vec2f(.017,.041)*t,0.);
    let wave=textureSampleLevel(brush,wrap,world.zx*vec2f(.274,.057)+.08*flow.rr+vec2f(.064,.012)*t,0.);
    let ripple=wave.g*.46+flow.r*.54;
    n=normalize(vec3f((flow.y-.5)*.49,1.,(wave.y-.5)*.87));
    let shine=pow(max(0.,dot(n,normalize(u.sun.xyz+eye))),248.);
    let reflection=mix(u.zenith.rgb,u.horizon.rgb,sqrt(max(0.,eye.y)))*.444;
    let glint=smoothstep(.598,.692,ripple);
    let gleam=textureSampleLevel(brush,wrap,world.xz*vec2f(.141,.773)+flow.yy*.134-vec2f(.017,.106)*t,0.);
    let wavefront=world.z*13.051+world.x*1.564-t*3.431+flow.x*13.06;
    let crest=smoothstep(.857,.98,sin(wavefront))*smoothstep(.493,.624,gleam.y);
    let sparkle=smoothstep(.677,.839,gleam.w)*smoothstep(.521,.621,gleam.y);
    let shade=visibility(f.shadow,.9);
    c=mix(albedo*(.737+.655*ripple),reflection,.054+rim*.36);
    c+=vec3f(.296,.687,.748)*(glint+.346*crest)+u.sunlight.xyz*(shine+.338*sparkle);
    c*=.517+.491*shade;
    return vec4f(fog(f.p,eye,dist,c),-dep);
  } else if(id==10u||id==19u){
    let bands=textureSampleLevel(brush,wrap,world.xz*vec2f(.05,.125)+vec2f(.02,-.015)*t,0.);
    let wave=bands.y*.4+.6*textureSampleLevel(brush,wrap,world.zx*.14+vec2f(.02,.012)*t,0.).x;
    if(id==19u){
      emit=vec3f(1.7,.26,.02)*smoothstep(.34,.61,wave)*1.6;
      c*=.21;
    }else{
      c=mix(c,u.horizon.rgb,clamp(.05+.56*rim+.27*wave,0.,.9));
      c+=vec3f(.4,.69,.76)*smoothstep(.65,.7,wave);
      spec=.9;
    }
  } else if(id==11u){
    c*=1.+textureFade*((strokes.w-.5)*.47+rough*.45);
    c*=.81+grain.r*.36;
  }
  let raw=dot(n,u.sun.xyz);
  let lit=max(0.,raw);
  let diff=smoothstep(-.25,.84,raw)*.38+lit*.62;
  let shade=visibility(f.shadow,lit);
  let direct=u.sunlight.rgb*shade*u.sun.w;
  let bounce=mix(vec3f(.76,.44,.47),vec3f(1.,1.05,1.19),n.y*.5+.5);
  var indirect=u.ambient.rgb*bounce*(.76+.24*max(0.,n.y));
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
    irradiance+=vec3f(.29,.125,.097)*max(.0,.72-raw);
    irradiance*=vec3f(1.044,1.,1.);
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
  let rimColor=rim*(.15+.48*max(0.,n.y)+.41*max(0.,dot(-eye,u.sun.xyz)))*u.horizon.rgb;
  var result=c*(irradiance*(1.-metal*.38)+local)+specular+emit+rimColor*(.24+.56*base);
  if(f.tint.a>1.){ result=mix(result,vec3f(1.8,.72,.47),min(.82,f.tint.a-1.)); }
  if(f.tint.a<1.){ result=mix(result,f.tint.rgb*1.6,.68+rim*.26); }
  return vec4f(fog(f.p,eye,dist,result),select(dep,f.tint.a,f.tint.a<1.));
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
 let y=pow(height,.416);
 let sky=mix(u.horizon.rgb,u.zenith.rgb,y);
 let sun=max(0.,dot(ray,u.sun.xyz));
 var cloudUv=ray.xz/(height+.12)*vec2f(.14,.21);
 cloudUv.x+=u.eye.w*.0016;
 let cloud=textureSampleLevel(brush,wrap,cloudUv,0.);
 let detail=textureSampleLevel(brush,wrap,cloudUv*2.62+u.eye.w*.0011,0.).x;
 let strength=.8*cloud.x+.17*detail+.13*cloud.y;
 let cover=smoothstep(.473,.583,strength)*smoothstep(.0,.12,height)*u.mist.w;
 let silver=1.-smoothstep(.505,.639,strength);
 let vapor=mix(u.horizon.rgb,u.zenith.rgb,.35)*(.89+silver*.57)+u.sunlight.rgb*(.19+silver*.42)*u.sun.w;
 var col=mix(sky,vapor,cover);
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
 let flare=pow(sun,8.)*.29+pow(sun,200.)*.58+smoothstep(.9983,.9989,sun)*1.54;
 col+=flare*u.sunlight.rgb*(1.-cover*.68)*u.sun.w;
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
@fragment fn fragmentMain(f:Full)->@location(0) vec4f {
 let texel=1./vec2f(textureDimensions(screen));
 var value=vec3f(0.);
 for(var j=-1;j<2;j++){
  for(var i=-1;i<2;i++){
   let c=tap(f.uv+vec2f(f32(i),f32(j))*texel*1.66).rgb;
   value+=max(c-vec3f(.81),vec3f(0.));
  }
 }
 return vec4f(value/9.,1.);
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
 var above=0.;
 for(var i=0;i<20;i++){
  distance=distance*1.234+.079;
  let p=u.camera*vec4f(origin+v*distance,1.);
  if(p.w<.04){break;}
  let pixel=p.xy/p.w*vec2f(.5,-.5)+.5;
  let edge=min(pixel,1.-pixel);
  if(min(edge.x,edge.y)<.01){break;}
  let value=textureSampleLevel(screen,filterScreen,pixel,0.);
  let delta=p.w-value.a;
  if(value.a>.05&&delta>0.&&delta<.628+.267*distance){
   let fade=smoothstep(.01,.08,min(edge.x,edge.y));
   return mix(base,value.rgb*vec3f(.67,.89,.92),strength*fade);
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
  let average=(a.rgb+b.rgb+l.rgb+r.rgb)*.25;
  let contrast=length(average-c);
  c=mix(c,average,smoothstep(.051,.29,contrast)*.38);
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
  let focus=-u.binormal.w;
  if(focus>0.){
   // Gather a soft-focus background and reject samples on the sharp subject.
   let isCamp=u.presentation.w>0.;
   let aperture=smoothstep(focus+1.4,focus+8.,depth)*select(1.,.382,isCamp);
   if(aperture>.05){
    var sum=c;
    var weight=1.;
    let reach=vec2f(1.,u.right.w/u.up.w)*.003*aperture;
    for(var i=1;i<=12;i++){
      let phi=f32(i)*2.399963;
      let d=vec2f(cos(phi),sin(phi))*reach*sqrt(f32(i)*.0833);
      let value=tap(q+d);
      let alpha=smoothstep(focus+.92,focus+2.35,value.a);
      sum+=value.rgb*alpha;
      weight+=alpha;
    }
    c=mix(c,sum/weight,.9*aperture);
   }
   c*=1.-smoothstep(focus+1.63,focus+5.,depth)*select(.31,.206,isCamp);
  }
 }
 let g0=glow(q);
 var light=g0*.3;
 for(var i=0;i<8;i++){
   let rad=f32(i)*2.399963;
   let off=vec2f(cos(rad),sin(rad))*texel*(5.+f32(i)*1.8);
   light+=glow(q+off)*.0875;
 }
 c=(c+light*select(.42,.16,low))*u.ambient.w;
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
 let dither=fract(52.982*(fract(dot(f.position.xy,vec2f(.06711056,.00583715)))));
 return vec4f(c+(dither-.5)/255.,1.);
}
`;
