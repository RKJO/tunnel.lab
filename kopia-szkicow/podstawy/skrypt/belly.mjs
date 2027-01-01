import {writeFileSync} from 'node:fs';
import * as L from './lib.mjs';import {N} from './base.mjs';
const {bodyOf,jerk,blend,defineClip,applyOverrides}=L;
const J=N.joints,ID='belly-neutral',mm=v=>Math.round(v*1000)/1000+0;
export const poseOf=(c,i)=>{const {tune}=c.waypoints[i];return tune?applyOverrides(N,tune):N};
const R=L.CHAMBER.radius;
// u>0 i u<0: skrajne ułożenia
const M={
 // przód: proste nogi, ręce cofnięte; tył: pięty do góry, ręce przed siebie
 przod:{plus:{knee:{bend:12},ankle:{point:35},shoulder:{abduct:64},elbow:{bend:92}},minus:{knee:{bend:88},shoulder:{abduct:112},elbow:{bend:58}},tilt:{nose:9}},
 // na boki w lewo: lewy łokieć i lewe kolano niżej, prawe wyżej
 bok:{plus:{left:{shoulder:{forward:24},hip:{extend:-20}},right:{shoulder:{forward:-8},hip:{extend:5}}},minus:{right:{shoulder:{forward:24},hip:{extend:-20}},left:{shoulder:{forward:-8},hip:{extend:5}}},tilt:{left:9}},
 // obrót w lewo: lewy bark w dół (skręt tułowia), prawe kolano w dół
 obrot:{plus:{left:{shoulder:{forward:16}},right:{shoulder:{forward:-8},hip:{extend:-20}},spineUpper:{twist:-9},spineMid:{twist:-7}},minus:{right:{shoulder:{forward:16}},left:{shoulder:{forward:-8},hip:{extend:-20}},spineUpper:{twist:9},spineMid:{twist:7}},tilt:{}},
 // góra: płasko i szeroko; dół: mocniejszy łuk, nadgarstki do barków, broda w górę
 gora:{plus:{spineLower:{arch:-1},spineUpper:{arch:-4},knee:{bend:22},elbow:{bend:62},shoulder:{abduct:94,forward:6},hip:{extend:-3}},minus:{spineLower:{arch:14},spineMid:{arch:9},spineUpper:{arch:7},hip:{extend:12},knee:{bend:62},elbow:{bend:132},shoulder:{abduct:70,forward:-12},head:{pitch:82}},tilt:{}},
};
const wp=(t,at,u,m,h=0,extra={})=>({t:mm(t),at:{x:mm(at[0]),y:mm(at[1]),z:mm(at[2])},poseId:ID,heading:L.r1((((h+180)%360)+360)%360-180),tune:{body:bodyOf(90,{nose:(u<0?m.tilt.back??m.tilt.nose??0:m.tilt.nose??0)*u+(extra.nose??0),left:(m.tilt.left??0)*u+(extra.left??0)}),joints:blend(J,m.plus,m.minus,u)}});
/** Tam, chwila w miejscu, z powrotem, chwila w miejscu. */
function shuttle(m,place,{leg=3,rest=.75,dt=.375,h=()=>0}={}){const w=[];let t=0;for(const dir of [1,-1]){const n=Math.round(leg/dt);for(let i=0;i<n;i++){const {s,u}=jerk(i/n);const k=dir>0?s:1-s;w.push(wp(t,place(k),u*dir,m,h(k)));t+=dt}for(let i=0;i<Math.round(rest/dt);i++){w.push(wp(t,place(dir>0?1:0),0,m,h(dir>0?1:0)));t+=dt}}return w}
const clip=(k,label,waypoints,closed=true)=>defineClip({id:`katalog-k${k}`,label,closed,facing:'fixed',waypoints,meta:{source:{catalogue:`K${k}`}}});
const Y=1.5;
const HF=.92,HB=.86; // ile lotu w przód i w tył mieści komora (środek miednicy)

/** Dopasowanie ręki: kąty, przy których łokieć i dłoń są tam, gdzie trzeba (układ: ciało poziomo, głowa na +Z, plecy +Y). */
function reach(side,target,elbowAt,start,extra={}){
  const keys=[['shoulder','abduct',5,175],['shoulder','forward',-60,110],['shoulder','twist',-90,90],['elbow','bend',0,145]];
  const cost=v=>{const j={[side]:{shoulder:{abduct:v[0],forward:v[1],twist:v[2]},elbow:{bend:v[3]}},...extra};const p=L.buildRig(applyOverrides({...N,body:{pitch:90,roll:0,yaw:0}},{joints:j})).position;
    const h=p[`hand_${side}`],e=p[`elbow_${side}`];return Math.hypot(h.x-target[0],h.y-target[1],h.z-target[2])+(elbowAt?.5*Math.hypot(e.x-elbowAt[0],e.y-elbowAt[1],e.z-elbowAt[2]):0)};
  let best=null;for(const s0 of [start,[30,-40,0,90],[30,-40,60,90],[30,-40,-60,90],[150,20,60,80],[150,20,-60,80]]){let v=[...s0],c=cost(v),st=24;while(st>.1){let ok=false;for(let k=0;k<4;k++)for(const d of [st,-st]){const w=[...v];w[k]=Math.min(keys[k][3],Math.max(keys[k][2],w[k]+d));const n=cost(w);if(n<c-1e-6){v=w;c=n;ok=true}}if(!ok)st/=2}if(!best||c<best.c)best={v,c}}
  const r=best.v.map(x=>L.r1(x));console.log('ręka',side,r.join(' '),'| błąd',best.c.toFixed(3));return {shoulder:{abduct:r[0],forward:r[1],twist:r[2]},elbow:{bend:r[3]}};
}
const S0=[86,1,86,109];
const pull=reach('right',[-.16,.15,.0],[-.38,.22,.16],S0), over=reach('left',[.06,.16,.93],[.34,.2,.66],S0);
M.otwarcie={plus:{right:pull,left:over,spineLower:{arch:9}},minus:{},tilt:{}};
M.delta={plus:{knee:{bend:6},ankle:{point:40},hip:{spread:10,extend:-2,rotate:8},shoulder:{abduct:42,forward:-6,twist:30},elbow:{bend:14},wrist:{bend:0,twist:0,deviate:0},head:{pitch:62}},minus:M.przod.minus,tilt:{nose:16,back:9}};
// mantis: łokcie niżej niż barki, mocniej zgięte, dłonie blisko, klatka i głowa wyżej
const up={spineLower:{arch:8},spineMid:{arch:6},spineUpper:{arch:6}};
const ml=reach('left',[.16,.1,.76],[.4,.06,.5],S0,up);
export const mantis={id:'katalog-k1',name:'Belly mantis',category:'belly',orientation:'belly',body:{pitch:90,roll:-97,yaw:0},joints:{...J,...up,head:{pitch:74},shoulder:ml.shoulder,elbow:ml.elbow},cues:['Łokcie trochę poniżej barków, mocniej zgięte.','Dłonie blisko siebie, przed twarzą.','Klatka i głowa wyżej niż w neutralnej, biodra dalej najniżej.'],meta:{source:{catalogue:'K1'}}};
const open2=[0,0,.35,.8,1,1,1,.7,.25,0,0,0];
const deltaLeg=()=>{const w=[];let t=0;const a=-HB,b=HF,n=8;for(let i=0;i<n;i++){const {s}=jerk(i/n);const u=[0,.55,1,1,.8,.1,-.7,-.45][i];w.push(wp(t,[0,Y,a+(b-a)*s],u,M.delta,0));t+=.3}for(let i=0;i<2;i++){w.push(wp(t,[0,Y,b],0,M.delta));t+=.3}for(let i=0;i<12;i++){const {s,u}=jerk(i/12);w.push(wp(t,[0,Y,b+(a-b)*s],-u,M.delta));t+=.3}for(let i=0;i<2;i++){w.push(wp(t,[0,Y,a],0,M.delta));t+=.3}return w};
const carving=()=>Array.from({length:16},(_,i)=>{const f=i/16*360,a=f*Math.PI/180,r=.95;return wp(i*.35,[r*Math.sin(a),Y,r*Math.cos(a)],-.75,M.bok,f+180)});
export const clips=[
 clip(2,'Belly: przód i tył',shuttle(M.przod,k=>[0,Y,-HB+(HF+HB)*k])),
 clip(3,'Belly: na boki',shuttle(M.bok,k=>[-1.3+2.6*k,Y,0])),
 clip(4,'Belly: obroty',shuttle(M.obrot,()=>[0,Y,0],{leg:3.75,h:k=>360*k})),
 clip(5,'Belly: góra i dół',shuttle(M.gora,k=>[0,1.0+1.1*k,0])),
 clip(6,'Belly: symulacja otwarcia',open2.map((u,i)=>wp(i*.4,[0,Y,0],u,M.otwarcie))),
 clip(7,'Belly: delta',deltaLeg()),
 clip(8,'Belly: carving',carving()),
];
export const check=()=>{let bad=0;for(const c of clips){let r=0,lo=9,jump=0;const d=L.clipDuration(c);let prev=null;for(let t=0;t<d+.05;t+=.05){const P=L.world(c,t%d,poseOf);for(const k in P)if(!['gaze','root'].includes(k)){r=Math.max(r,Math.hypot(P[k].x,P[k].z));lo=Math.min(lo,P[k].y);if(prev)jump=Math.max(jump,P[k].distanceTo(prev[k])/.05)}prev=P}console.log(c.label,'| punktów',c.waypoints.length,'| czas',d.toFixed(2),'| do szyby',(R-r).toFixed(2),'| nad siatką',lo.toFixed(2),'| najszybciej m/s',jump.toFixed(1),'| zakresy',L.ranges(c,N).join(' ')||'ok')}};
check();
L.sheet('k2.svg',clips[0],poseOf,[0,.5,1.1,2,2.5,4.25,5.2]);L.sheet('k4.svg',clips[2],poseOf,[0,.6,1.2,2.6,3.2,5.1,7.5]);
L.sheet('k6.svg',clips[4],poseOf,[0,.8,1.2,1.6,2.0,2.8,3.2]);L.sheet('k7.svg',clips[5],poseOf,[0,.3,.6,1.0,1.5,1.9,4]);L.sheet('k8.svg',clips[6],poseOf,[0,1,2,3,4,5],[['przód',0,5],['z góry, droga',180,89]],false);
L.sheet('k1.svg',defineClip({id:'m',closed:false,facing:'fixed',waypoints:[{t:0,at:{x:0,y:1.5,z:0},heading:-97,poseId:'m'}]}),()=>mantis,[0],[['bok',90,5],['przód',0,5],['z góry',180,89]]);

import {clipToJSON} from '../../../src/anim/clip.js';import {poseToJSON,definePose} from '../../../src/poses/schema.js';
const pack=[{...poseToJSON(definePose(mantis)),meta:mantis.meta},...clips.map(c=>({...clipToJSON(c),label:c.label}))];
writeFileSync('podstawy-1-belly.json','[\n'+pack.map(x=>JSON.stringify(x)).join(',\n')+'\n]\n');console.log('paczka',pack.length);
