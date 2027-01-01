import * as THREE from '../../../node_modules/three/build/three.module.js';
import {writeFileSync} from 'node:fs';
import {sampleClip,clipDuration,defineClip,flightLimit} from '../../../src/anim/clip.js';
import {applyOverrides,TUNABLE} from '../../../src/poses/tunable.js';
import {buildRig} from '../../../src/scene/rig.js';
import {CHAMBER} from '../../../src/scene/dimensions.js';
export {THREE,sampleClip,clipDuration,defineClip,flightLimit,applyOverrides,buildRig,CHAMBER};
export const r1=(v,k=10)=>Math.round(v*k)/k+0;
const D=Math.PI/180;
const q=(x,y,z,a)=>new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(x,y,z),a*D);
/** Ułożenie ciała: baza (pitch) + pochylenie głową w dół i przechył na lewy bok, w układzie flyera patrzącego na +Z. */
export function bodyOf(pitch,{nose=0,left=0,yaw=0}={}){
  const Q=q(0,1,0,yaw).multiply(q(0,0,1,-left)).multiply(q(1,0,0,nose)).multiply(q(1,0,0,pitch));
  const e=new THREE.Euler().setFromQuaternion(Q,'XYZ');
  return {pitch:r1(e.x/D),yaw:r1(e.y/D),roll:r1(e.z/D)};
}
/** Ruch z miejsca na miejsce bez szarpnięcia; u = praca ciała: rusza z wyprzedzeniem, na końcu hamuje ruchem przeciwnym. */
export const jerk=(x)=>{const s=x*x*x*(10-15*x+6*x*x),v=30*x*x*(1-x)**2/1.875,a=(60*x-180*x*x+120*x**3)/5.7735;return {s,u:Math.max(-1,Math.min(1,0.5*v+0.8*a))}};
export const mix=(n,p,u)=>n+(p-n)*u;
/** Kąty między neutralną (z) a skrajnymi (plus dla u>0, minus dla u<0). */
export function blend(base,plus,minus,u){
  const get=(o,path)=>path.reduce((a,k)=>a?.[k],o);const out={};
  const paths=new Set();const walk=(o,p)=>{for(const k in o)typeof o[k]==='object'?walk(o[k],[...p,k]):paths.add([...p,k].join('.'))};walk(plus,[]);walk(minus,[]);
  for(const p of paths){const path=p.split('.');const bp=['left','right'].includes(path[0])?path.slice(1):path;const n=get(base,bp)??0;const t=u>=0?get(plus,path):get(minus,path);
    const v=r1(mix(n,t??n,Math.abs(u)));let o=out;path.slice(0,-1).forEach(k=>o=(o[k]??={}));o[path.at(-1)]=v}
  return out;
}
export function ranges(clip,base){const bad=[];for(const w of clip.waypoints){const j=w.tune?.joints??{};for(const side of [null,'left','right'])for(const g in (side?j[side]??{}:j)){if(['left','right'].includes(g))continue;for(const a in (side?j[side]:j)[g]){const v=(side?j[side]:j)[g][a];const c=TUNABLE.find(c=>c.group===g&&c.angle===a);if(!c)bad.push('brak '+g+'.'+a);else if(v<c.min||v>c.max||(c.athl&&(v<c.athl[0]||v>c.athl[1])))bad.push(`${g}.${a}=${v}`)}}}return [...new Set(bad)]}
const limbs=s=>[[[`shoulder_${s}`,.062],[`elbow_${s}`,.05]],[[`elbow_${s}`,.05],[`wrist_${s}`,.038],[`hand_${s}`,.042]],[[`hip_${s}`,.1],[`knee_${s}`,.066]],[[`knee_${s}`,.066],[`ankle_${s}`,.045]],[[`ankle_${s}`,.05],[`foot_${s}`,.036]]];
const SOL=[...limbs('left').map(x=>[x,1]),...limbs('right').map(x=>[x,2]),[[['shoulder_left',.07],['shoulder_right',.07],['spineB',.13]],0],[[['spineB',.13],['hip_left',.1],['hip_right',.1]],0],[[['neck',.055],['head',.06]],0]];
export function world(clip,t,poseOf){const s=sampleClip(clip,t,null,{poseOf});const {position}=buildRig(s.pose,{applyBodyOrientation:false});const P={};for(const k in position)P[k]=position[k].clone().applyQuaternion(s.orientation).add(new THREE.Vector3(s.at.x,s.at.y,s.at.z));return P}
const hull=pts=>{const c=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);const s=[...pts].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);const h=l=>{const o=[];for(const p of l){while(o.length>1&&c(o.at(-2),o.at(-1),p)<=0)o.pop();o.push(p)}return o.slice(0,-1)};return[...h(s),...h(s.reverse())]};
/** Widok: az 0 = z przodu (+Z patrzy na nas), 90 = z boku, el = z góry. */
export function draw(P,az,el,cx,cy,sc){const V=q(1,0,0,el).multiply(q(0,1,0,-az));const at=v=>{const p=v.clone().applyQuaternion(V);return[cx+p.x*sc,cy-p.y*sc,p.z]};
  const col=[['#d8cfc6'],['#ef6a52'],['#58a6ff']];const sh=SOL.map(([n,c])=>{const k=n.map(([a,r])=>[at(P[a]),r*sc]);return{pts:hull(k.flatMap(([o,r])=>Array.from({length:12},(_,i)=>[o[0]+r*Math.cos(i*Math.PI/6),o[1]+r*Math.sin(i*Math.PI/6)]))),z:k.reduce((a,[o])=>a+o[2],0)/k.length,c:col[c][0]}});
  const sk=P.head.clone().lerp(P.headTop,.4);const o=at(sk);const gz=P.gaze.clone().sub(P.head).normalize();const f=at(sk.clone().addScaledVector(gz,.08));
  sh.push({circ:[o[0],o[1],.135*sc],z:o[2],c:'#b9aea4'});if(f[2]-o[2]>-.02)sh.push({circ:[f[0],f[1],.065*sc],z:o[2]+.001,c:'#333'});
  return sh.sort((a,b)=>a.z-b.z).map(s=>s.circ?`<circle cx="${s.circ[0].toFixed(1)}" cy="${s.circ[1].toFixed(1)}" r="${s.circ[2].toFixed(1)}" fill="${s.c}" stroke="#111" stroke-width=".6"/>`:`<polygon points="${s.pts.map(p=>p[0].toFixed(1)+','+p[1].toFixed(1)).join(' ')}" fill="${s.c}" stroke="#111" stroke-width=".6"/>`).join('')}
/** Arkusz: wiersze = widoki, kolumny = chwile. Lewa strona ciała czerwona, prawa niebieska. */
export function sheet(file,clip,poseOf,times,views=[['bok',90,5],['przód',0,5],['z góry',180,89]],follow=true){const W=190,H=170,sc=70;let o='';
  views.forEach(([n,az,el],r)=>times.forEach((t,c)=>{const P=world(clip,t,poseOf);const at=sampleClip(clip,t,null,{poseOf}).at;if(follow)for(const k in P)P[k].sub(new THREE.Vector3(at.x,at.y,at.z));const x=c*W+W/2,y=r*H+H/2+14;o+=`<rect x="${c*W}" y="${r*H+14}" width="${W}" height="${H}" fill="none" stroke="#333"/>`+draw(P,az,el,x,y,sc);if(!r)o+=`<text x="${c*W+4}" y="11" fill="#fff" font-size="11">${t.toFixed(2)}s x${at.x.toFixed(2)} y${at.y.toFixed(2)} z${at.z.toFixed(2)}</text>`;if(!c)o+=`<text x="4" y="${r*H+30}" fill="#fa0" font-size="12">${n}</text>`}));
  writeFileSync(file,`<svg xmlns="http://www.w3.org/2000/svg" width="${W*times.length}" height="${H*views.length+14}" style="background:#15100d"><rect width="100%" height="100%" fill="#15100d"/>${o}</svg>`)}
