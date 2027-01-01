import { densityColors, firstKill } from '../world/killDensity';

// Approximate linear pigments for the shared illustration finish.
const palette = densityColors.map((hex) => {
  const rgb = [1, 3, 5].map((offset) => {
    const channel = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return (channel ** 2 * (0.8 + channel * 0.62)).toFixed(4);
  });
  return 'vec3f(' + rgb.join(',') + ')';
});

export const densitySource = /* wgsl */ `
fn killLevel(cell:vec2i)->f32{
  if(any(cell<vec2i(0)) || any(cell>=vec2i(16))){return 0.;}
  let block=u.kills[cell.y][cell.x/4];
  return unpack4x8unorm(block)[cell.x%4];
}
// Interpolate the four neighbouring measurements on the actual floor.
// Feather toward blank ground, preserving the value at every cell centre.
fn killDensity(rgb:vec3f,xz:vec2f)->vec3f{
  if(u.report.x<=0.){return rgb;}
  let p=xz*u.report.x+7.5;
  let cell=vec2i(floor(p));
  let f=fract(p);
  let t=f*f*(3.-2.*f);
  let a=mix(killLevel(cell),killLevel(cell+vec2i(1,0)),t.x);
  let b=mix(killLevel(cell+vec2i(0,1)),killLevel(cell+vec2i(1,1)),t.x);
  let intensity=mix(a,b,t.y);
  let muted=mix(vec3f(luminance(rgb))*vec3f(.7,.88,1.),rgb,.38)*.56;
  if(intensity<.004){return muted;}
  let colors=array<vec3f,5>(${palette.join(',')});
  let ramp=4.*saturate((intensity*255.-${firstKill}.)/${255 - firstKill}.);
  let lower=min(3u,u32(ramp));
  let color=mix(colors[lower],colors[lower+1u],ramp-f32(lower));
  let edge=mix(muted,vec3f(.009,.005,.051),.8*smoothstep(.004,.086,intensity));
  let fill=mix(edge,color,.94*smoothstep(.074,.21,intensity));
  let centre=length(min(f,1.-f));
  let highlight=(1.-smoothstep(.043,.079,centre))*smoothstep(.15,.21,intensity);
  return mix(fill,vec3f(1.7,1.58,1.39),highlight);
}
`;
