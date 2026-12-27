import type {Home} from '../../../packages/progression/types';
import {DAY,type Mood} from './pipeline';

export interface Region {
 stone:number; trim:number; roof:number; cloth:number; tree:number; leaves:number;
 ground:number; turf:number; road:number; metal:number; light:number; weather:string;
 mood:Mood;
}
export const DUSK:Mood={
 sun:[.54,.25,.83],strength:.87,ambient:[.26,.28,.45],key:[1.36,.71,.37],
 horizon:[1.41,.63,.36],zenith:[.125,.135,.411],fog:[.42,.293,.485],
 exposure:1,near:6,density:.03,stars:.08,clouds:.73
};
export const NIGHT:Mood={
 sun:[-.51,.54,.75],strength:.85,ambient:[.242,.266,.457],key:[.43,.616,1.034],
 horizon:[.061,.12,.246],zenith:[.005,.014,.077],fog:[.034,.067,.135],
 exposure:.98,near:7,density:.026,stars:.93,clouds:.34
};
export const CAMP:Mood={
 ...NIGHT,ambient:[.178,.197,.364],key:[.34,.73,1.41],sun:[-.66,.51,.51],strength:.88,
 horizon:[.072,.152,.323],zenith:[.005,.023,.094],fog:[.027,.073,.193],
 near:7.51,density:.031,clouds:.49,
};
const keep:Region={
 stone:0x9aa1ae,trim:0xc2b8a7,roof:0x315d79,cloth:0xb83932,tree:0x497153,leaves:0xd9863d,
 ground:0x917563,turf:0x699148,road:0xa88e74,metal:0xc28843,light:0xffbc53,weather:'embers',
 mood:{...DAY,sun:[-.61,.78,.28],key:[1.21,.912,.604],horizon:[.645,.759,.92],zenith:[.025,.197,.485],fog:[.278,.441,.697],density:.012,clouds:.81},
};
export const regions:Region[]=[
 keep,
 {
  stone:0x7d9280,trim:0xb2c589,roof:0x316857,cloth:0x78a248,tree:0x4c944d,leaves:0xebb170,
  ground:0x657844,turf:0x609343,road:0x9da081,metal:0xa3995d,light:0x9ffa8a,weather:'petals',
  mood:{...DAY,sun:[.27,.85,.39],ambient:[.312,.438,.46],key:[1.02,1.05,.578],horizon:[.78,.975,.872],zenith:[.064,.293,.373],fog:[.376,.586,.532],density:.026},
 },
 {
  stone:0xa78a6f,trim:0xb8a587,roof:0x557268,cloth:0x21798c,tree:0x426644,leaves:0xbed562,
  ground:0x73654d,turf:0x719f62,road:0x927e65,metal:0xe79858,light:0x65dfef,weather:'rain',
  mood:{...DAY,sun:[.73,.69,-.24],strength:.74,ambient:[.392,.422,.516],key:[1.13,.91,.72],horizon:[.65,.72,.81],zenith:[.118,.246,.419],fog:[.39,.51,.63],density:.024,clouds:1},
 },
 {
  stone:0x746580,trim:0xad8c93,roof:0x463d69,cloth:0x804364,tree:0x514b62,leaves:0xf4827a,
  ground:0x766075,turf:0x61556c,road:0xaa867f,metal:0xc88b51,light:0xff9873,weather:'dust',
  mood:{...DUSK,sun:[-.77,.39,.33],key:[1.25,.737,.63],horizon:[.986,.454,.497],fog:[.431,.238,.427],density:.019},
 },
 {
  stone:0x8097ae,trim:0xb2cce2,roof:0x3c617f,cloth:0x4467b3,tree:0x366978,leaves:0xa4b8ff,
  ground:0xadc2d1,turf:0xb3cad7,road:0x7087a0,metal:0x99bddd,light:0x7de3ff,weather:'snow',
  mood:{...DAY,sun:[-.73,.48,-.4],ambient:[.415,.474,.689],key:[.89,.946,1.055],strength:.9,horizon:[.702,.841,1.084],zenith:[.109,.219,.458],fog:[.58,.74,.96],density:.028},
 },
 {
  stone:0x49455a,trim:0x876050,roof:0x422f42,cloth:0xb9392b,tree:0x431d25,leaves:0xd95424,
  ground:0x493842,turf:0x65443e,road:0x7b5b54,metal:0xab6243,light:0xff6728,weather:'cinders',
  mood:{...DUSK,sun:[.77,.4,.32],ambient:[.414,.255,.351],key:[1.34,.471,.208],strength:1.04,horizon:[1.53,.39,.112],zenith:[.269,.043,.049],fog:[.487,.157,.128],density:.026},
 },
 {
  stone:0x839d9e,trim:0xcdc99b,roof:0x346168,cloth:0xdfbe64,tree:0x379a8a,leaves:0x9cc35b,
  ground:0x879667,turf:0x7aac60,road:0xad9d74,metal:0xc9a750,light:0xabf9ec,weather:'wind',
  mood:{...DAY,sun:[.42,.93,.1],strength:1.12,horizon:[.851,1.,1.142],zenith:[.026,.317,.656],fog:[.52,.796,.957],density:.015},
 },
 {
  stone:0x666d95,trim:0xadabcc,roof:0x48467b,cloth:0x5559aa,tree:0x374463,leaves:0xbd84ff,
  ground:0x53506e,turf:0x554669,road:0x747595,metal:0xe0b073,light:0xb3c6ff,weather:'stars',
  mood:{...NIGHT,ambient:[.326,.371,.584],sun:[-.377,.498,.844],key:[.632,.641,1.226],density:.017,clouds:.11},
 },
 {
  stone:0x53566b,trim:0x8c8392,roof:0x473346,cloth:0xb04352,tree:0x435262,leaves:0xbd5368,
  ground:0x56434e,turf:0x785552,road:0x7f727f,metal:0xb77b5c,light:0xff874d,weather:'storm',
  mood:{...DUSK,sun:[.67,.61,-.28],ambient:[.296,.33,.447],key:[.971,.686,.747],horizon:[.47,.456,.655],zenith:[.077,.061,.16],fog:[.267,.237,.338],density:.026},
 },
 {
  stone:0x525276,trim:0x9990bd,roof:0x473267,cloth:0x854492,tree:0x40335b,leaves:0xc680ed,
  ground:0x554166,turf:0x605783,road:0x7d68a1,metal:0x9c7bc8,light:0xea71ff,weather:'rift',
  mood:{...NIGHT,sun:[-.57,.73,.11],ambient:[.416,.31,.544],key:[.937,.56,1.096],strength:1.081,horizon:[.597,.241,.782],zenith:[.062,.026,.186],fog:[.337,.148,.537],density:.021},
 },
 {...keep,roof:0x436a9e,cloth:0x264186,light:0x64ece7,weather:''},
];
export function regionStyle(map:number,home?:Home):Region {
 if(map!==10||!home)return regions[map]??keep;
 const style=regions[[10,4,6,9][home.theme]??10];
 const mood=[DAY,DUSK,NIGHT,{...DAY,sun:[-.8,.41,-.35],horizon:[1.176,.72,.569],key:[1.26,.78,.56]} as Mood][home.light]??DAY;
 return {...style,mood,weather:['','rain','snow','fireflies'][home.weather]??''};
}

