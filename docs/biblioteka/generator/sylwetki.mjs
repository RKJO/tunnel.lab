// Sylwetki Pozycji jako SVG do podglądu; kąty czterech opublikowanych są z publicznego API (24.12.2026).
import { writeFileSync } from 'node:fs';
import { POSES } from '../../../src/poses/index.js';
import { silhouette } from '../../../src/ui/silhouette.js';
const pub = {
 'back-neutral':{body:{yaw:0,roll:-60,pitch:-90},joints:{hip:{extend:-89,rotate:16,spread:-11},head:{pitch:0},knee:{bend:75},ankle:{roll:11,point:-6},elbow:{bend:64},pelvis:{tuck:-29},clavicle:{lift:0,forward:-15},shoulder:{twist:73,abduct:133,forward:27},spineMid:{arch:2},spineLower:{arch:0},spineUpper:{arch:0,twist:0}}},
 'belly-neutral':{body:{yaw:0,roll:-97,pitch:90},joints:{hip:{extend:0,rotate:23,spread:17},head:{pitch:70},knee:{bend:46},ankle:{point:20},elbow:{bend:109},wrist:{bend:-5,twist:30,deviate:20},pelvis:{hike:0,tuck:-0.6},clavicle:{lift:-10,forward:-20},shoulder:{twist:86,abduct:86,forward:1},spineMid:{arch:0},spineLower:{arch:5},spineUpper:{arch:-1,twist:0}}},
 'head-down-neutral':{body:{yaw:0,roll:0,pitch:180},joints:{hip:{extend:0,spread:14},head:{pitch:-1},knee:{bend:102},ankle:{roll:-11,point:-12},elbow:{bend:57},pelvis:{tuck:4},clavicle:{lift:6,forward:-2},shoulder:{twist:9,abduct:58,forward:40},spineMid:{arch:8},spineLower:{arch:-19},spineUpper:{arch:15,twist:0}}},
 'sit-neutral':{body:{yaw:-20,roll:0,pitch:0},joints:{hip:{extend:-98,rotate:9,spread:18},head:{pitch:-6},knee:{bend:99},ankle:{roll:-18,point:-15},elbow:{bend:101},pelvis:{tuck:-7.2},clavicle:{lift:1,forward:-24},shoulder:{twist:-24,abduct:93,forward:17},spineMid:{arch:0.7},spineLower:{arch:7.9},spineUpper:{arch:8}}},
};
const out = {};
for (const p of POSES) {
  const pose = pub[p.id] ? { ...p, ...pub[p.id] } : p;
  const { box, shapes } = silhouette(pose);
  const side = Math.max(box[2]-box[0], box[3]-box[1], 150) + 6;
  out[p.id] = { name: p.name, o: p.orientation ?? p.category, v: [(box[0]+box[2]-side)/2,(box[1]+box[3]-side)/2,side,side].map(x=>Math.round(x)).join(' '),
    s: shapes.map(s => [s.d.replace(/-?\d+\.\d+/g, x=>Math.round(+x)), s.visor ? -1 : Math.round(45+55*s.shade)]) };
}
writeFileSync(new URL('sylwetki.json', import.meta.url), JSON.stringify(out));
