
import {POSES} from '../../../src/poses/index.js';

const r=POSES.find(p=>p.id==='belly-neutral');
export const N={...r,body:{yaw:0,roll:-97,pitch:90},joints:{hip:{extend:0,rotate:23,spread:17},head:{pitch:70},knee:{bend:46},ankle:{point:20},elbow:{bend:109},wrist:{bend:-5,twist:30,deviate:20},pelvis:{hike:0,tuck:-0.6},clavicle:{lift:-10,forward:-20},shoulder:{twist:86,abduct:86,forward:1},spineMid:{arch:0},spineLower:{arch:5},spineUpper:{arch:-1,twist:0}}};



