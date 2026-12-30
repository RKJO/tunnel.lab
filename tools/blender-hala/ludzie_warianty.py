# pose units: metres for a 1.75 m person (scaled by height); hip-relative arm targets; angles in degrees
# head/spine/pelvis tuples: (forward pitch, side lean, yaw). footX: (x, y, yaw[, lift])
def ST(w=1, yaw=0, look=-14, **kw):
    """relaxed contrapposto; w=+1 weight on the person's left leg, -1 on the right"""
    d = dict(footL=(.12 if w > 0 else .15, -.02 if w > 0 else -.10, 12 if w > 0 else 24),
             footR=(-.12 if w < 0 else -.15, -.02 if w < 0 else -.10, -12 if w < 0 else -24),
             shift=(.045 * w, 0, 0), hiproll=-3.5 * w, spine=(-1, 5 * w, 3 * w), head=(look, -3 * w, -4 * w))
    d.update(kw)
    return d
def HANG(s, x=.27, y=-.04, z=-.10):
    g = 1 if s == 'L' else -1
    return dict(w=(g * x, y, z), f=(g * .02, -.22, -1), p=(-g, .15, 0), e=(g * .35, 1, 0))
def POCKET(s):
    g = 1 if s == 'L' else -1
    return dict(w=(g * .215, -.035, -.035), f=(-g * .10, -.45, -1), p=(-g, .25, 0), e=(g * .9, .9, 0), curl=(12, 14, 16, 18))
CROSS_R = dict(rel='chest', w=(.09, -.275, -.15), f=(1, .10, .10), p=(0, 1, .1), e=(-.8, .25, -1), curl=(26, 28, 30, 32))
CROSS_L = dict(rel='chest', w=(-.075, -.315, -.115), f=(-1, .30, -.10), p=(0, 1, -.1), e=(.8, .25, -1), curl=(26, 28, 30, 32))

_SOFA = dict(seat=.45, pelvis=8, shift=(0, .0, 0))
VARIANTS = [
  dict(name='p01_stand_m', pose='stand', seed=1, sex='m', age=48, height=1.80, muscle=.5, weight=.62, top='shirt', bottom='chino', collar='collar',
       hair=dict(kind='short', line='reced', top=.020, side=.011, front=.018, amp=.003),
       posep=ST(1, armL=HANG('L'), armR=POCKET('R')),
       pal=dict(top=(.42,.50,.60), bottom=(.045,.05,.065), hair=(.32,.31,.30), shoes=(.05,.035,.03))),
  dict(name='p02_stand_f', pose='stand', seed=2, sex='f', age=26, height=1.67, muscle=.45, weight=.42, top='tshirt_w', bottom='jeans',
       hair=dict(kind='pony', line='up', top=.013, side=.008, front=.012, amp=.002, len=.30, tail_el=28),
       posep=ST(-1, look=-18, armL=HANG('L', .235), armR=dict(w=(-.205, .045, .115), f=(.45, .55, -.75), p=(.8, -.45, .1), e=(-1, .5, 0), curl=(10, 10, 12, 14))),
       pal=dict(top=(.62,.60,.56), bottom=(.10,.16,.27), hair=(.30,.17,.07), shoes=(.7,.7,.7))),
  dict(name='p03_stand_m', pose='stand', seed=3, sex='m', age=34, height=1.86, muscle=.55, weight=.48, top='jacket', bottom='slim', collar='collar',
       hair=dict(kind='short', top=.036, side=.013, front=.040, amp=.005),
       posep=ST(-1, look=-12, armL=HANG('L', .275), armR=HANG('R', .27, -.09)),
       pal=dict(top=(.028,.045,.11), bottom=(.03,.035,.06), hair=(.06,.035,.02), shoes=(.10,.055,.03))),
  dict(name='p04_stand_phone_f', pose='stand_phone', seed=4, sex='f', age=29, height=1.70, muscle=.42, weight=.42, top='tshirt_w', bottom='slim', topx=dict(sleeve=.38, neck=.004, neck_tilt=.75), pin_sleeves=(.05, .3),
       hair=dict(kind='long', line='long', len=.30, top=.024, side=.017, front=.020, amp=.004, part=.03),
       posep=ST(1, look=-10, phone=dict(off=(0, -.25, .01), elbow=1.1), clavL=(9, 8), clavR=(9, 8)),
       pal=dict(top=(.02,.02,.022), bottom=(.03,.03,.035), hair=(.60,.38,.15), shoes=(.6,.6,.6))),
  dict(name='p05_stand_phone_m', pose='stand_phone', seed=5, sex='m', age=38, height=1.82, muscle=.6, weight=.55, top='tshirt', bottom='jeans',
       hair=dict(kind='short', top=.030, side=.016, front=.026, amp=.007), beard=.45,
       posep=ST(-1, look=-13, phone=dict(off=(.01, -.27, .035), elbow=1.3), clavL=(10, 8), clavR=(10, 8)),
       pal=dict(top=(.03,.03,.033), bottom=(.07,.11,.20), hair=(.16,.09,.045), shoes=(.5,.5,.5))),
  dict(name='p06_stand_phone_f', pose='stand_phone', seed=6, sex='f', age=45, height=1.63, muscle=.4, weight=.60, top='tshirt_w', bottom='slim', dress=dict(skirt=.02, sflare=.05),
       pin_sleeves=(.05, .3), tt=560, topx=dict(hem=.03, straight=.6, flare=.002, neck_tilt=.6, neck=-.004), hair=dict(kind='bob', line='long', len=.115, top=.028, side=.020, front=.020, amp=.004, taper=.03, open=58),
       posep=ST(-1, look=-12, phone=dict(off=(0, -.235, -.01), elbow=.8), clavL=(5, 8), clavR=(5, 8)),
       pal=dict(top=(.30,.03,.05), bottom=(.025,.025,.03), hair=(.045,.025,.018), shoes=(.05,.04,.04))),
  dict(name='p07_stand_phone_m', pose='stand_phone', seed=7, sex='m', age=22, height=1.77, muscle=.45, weight=.40, top='hoodie', bottom='jeans', collar='hood', tt=550,
       hair=dict(kind='short', top=.045, side=.028, front=.045, amp=.010, rows=11, tris=520),
       posep=ST(1, look=-14, phone=dict(off=(0, -.26, .02), elbow=1.3, land=True), clavL=(8, 8), clavR=(8, 8)),
       pal=dict(top=(.16,.17,.18), bottom=(.05,.06,.09), hair=(.28,.15,.06), shoes=(.75,.75,.75))),
  dict(name='p08_stand_arms_m', pose='stand_arms', seed=8, sex='m', age=58, height=1.75, muscle=.5, weight=.72, top='longsleeve', bottom='chino', collar='band',
       hair=dict(kind='bald'), beard=.25, pin_sleeves=(.55, .95),
       posep=ST(1, look=-12, armR=CROSS_R, armL=CROSS_L, clavL=(0, 10), clavR=(0, 10)),
       pal=dict(top=(.05,.055,.06), bottom=(.16,.13,.095), hair=(.3,.3,.3), shoes=(.06,.05,.05))),
  dict(name='p09_clap_f', pose='clap', seed=9, sex='f', age=35, height=1.72, muscle=.45, weight=.5, top='longsleeve', bottom='wide',
       hair=dict(kind='bun', line='up', top=.012, side=.008, front=.012, amp=.002, tail_el=42),
       posep=ST(1, look=-16, armL=dict(rel='chest', w=(.085, -.33, -.10), f=(-.35, -.55, .75), p=(-1, .1, -.2), e=(.7, .2, -1), curl=(8, 8, 10, 12)),
                armR=dict(rel='chest', w=(-.06, -.32, -.125), f=(.30, -.65, .65), p=(1, .1, .2), e=(-.7, .2, -1), curl=(6, 6, 8, 10)), clavL=(3, 8), clavR=(3, 8)),
       pal=dict(top=(.05,.20,.20), bottom=(.03,.03,.035), hair=(.035,.02,.015), shoes=(.6,.58,.55))),
  dict(name='p10_sit_sofa_m', pose='sit_sofa', seed=10, sex='m', age=41, height=1.79, muscle=.5, weight=.58, topx=dict(hem=-.065), top='shirt', bottom='jeans', collar='collar',
       hair=dict(kind='short', top=.022, side=.012, front=.022, amp=.004),
       posep=dict(seat=.45, pelvis=14, spine=(26, 3, 4), head=(-44, -2, -6), footL=(.17, -.50, 12), footR=(-.14, -.40, -14), kneeL=(.28, -1, 1), kneeR=(-.22, -1, 1),
                  armL=dict(w=(.075, -.50, .17), f=(-.55, -.75, -.35), p=(-.7, .3, -.5), e=(.7, .5, -.4), curl=(25, 25, 25, 25)),
                  armR=dict(w=(-.065, -.52, .15), f=(.6, -.7, -.3), p=(.6, .3, -.6), e=(-.7, .5, -.4), curl=(22, 24, 24, 24)), clavL=(0, 8), clavR=(0, 8)),
       pal=dict(top=(.60,.62,.66), bottom=(.05,.07,.12), hair=(.05,.03,.02), shoes=(.08,.05,.035))),
  dict(name='p11_sit_sofa_f', pose='sit_sofa', seed=11, sex='f', age=31, height=1.66, muscle=.42, weight=.46, pin_sleeves=(.0, .5), top='longsleeve', bottom='slim',
       hair=dict(kind='long', line='long', len=.20, top=.026, side=.019, front=.022, amp=.005, part=-.035),
       posep=dict(seat=.45, pelvis=-4, spine=(8, -5, -5), head=(-16, 5, 8), footL=(.05, -.46, 6), footR=(-.09, -.56, -10), kneeL=(.02, -1, 1), kneeR=(-.08, -1, 1),
                  armL=dict(w=(.30, .06, .02), f=(.35, -.75, -.35), p=(0, -.1, -1), e=(.6, 1, .3), curl=(6, 6, 8, 8)),
                  armR=dict(w=(-.055, -.30, .115), f=(.45, -.85, -.12), p=(.05, -.1, -1), e=(-.9, .5, 0), curl=(10, 12, 14, 16))),
       pal=dict(top=(.19,.17,.16), bottom=(.03,.035,.05), hair=(.24,.11,.045), shoes=(.65,.65,.65))),
  dict(name='p12_sit_floor_m', pose='sit_floor', seed=12, sex='m', age=24, height=1.78, muscle=.5, weight=.45, top='tshirt', bottom='jeans',
       hair=dict(kind='short', top=.034, side=.015, front=.030, amp=.007),
       posep=dict(seat=0, pelvis=-12, spine=(30, 2, 3), head=(-34, 0, -3), footL=(.13, -.52, 10), footR=(-.12, -.58, -8), kneeL=(.12, -.3, 1), kneeR=(-.14, -.3, 1),
                  armL=dict(w=(.11, -.50, .27), f=(-.95, -.12, -.2), p=(0, 1, 0), e=(.9, .3, .1), curl=(16, 18, 18, 18)),
                  armR=dict(w=(-.10, -.53, .24), f=(.95, -.1, -.1), p=(0, 1, 0), e=(-.9, .3, .1), curl=(20, 22, 24, 24)), clavL=(0, 14), clavR=(0, 14)),
       pal=dict(top=(.08,.11,.20), bottom=(.06,.065,.075), hair=(.03,.02,.015), shoes=(.7,.7,.7))),
  dict(name='p13_sit_floor_f', pose='sit_floor', seed=13, sex='f', age=27, height=1.65, muscle=.42, weight=.45, pin_sleeves=(.7, 1.3), top='hoodie', bottom='slim', collar='hood',
       hair=dict(kind='pony', line='up', top=.014, side=.009, front=.013, amp=.002, len=.24, tail_el=35),
       posep=dict(seat=0, pelvis=-6, spine=(18, -2, -4), head=(-32, 2, 5), footL=(-.13, -.30, 0, .035), footR=(.13, -.40, 0, .035),
                  kneeL=(1, -.55, .42), kneeR=(-1, -.55, .42), footRL='shin', footRR='shin',
                  armL=dict(w=(.20, -.27, .205), f=(-.5, -.85, -.12), p=(0, -.2, -1), e=(.9, .6, -.2), curl=(14, 16, 18, 18)),
                  armR=dict(w=(-.17, -.30, .215), f=(.55, -.8, -.10), p=(0, -.2, -1), e=(-.9, .6, -.2), curl=(14, 16, 18, 18))),
       pal=dict(top=(.33,.05,.06), bottom=(.025,.025,.03), hair=(.07,.04,.025), shoes=(.55,.55,.55))),
  dict(name='p14_sit_floor_f', pose='sit_floor', seed=14, sex='f', age=33, height=1.69, muscle=.42, weight=.5, top='tshirt_w', bottom='jeans', topx=dict(sleeve=.38, neck=.004, neck_tilt=.75), pin_sleeves=(.05, .3),
       hair=dict(kind='long', line='long', len=.22, top=.024, side=.017, front=.020, amp=.004, part=.03),
       posep=dict(seat=0, pelvis=-4, spine=(10, 3, 4), head=(-22, -2, -4), footL=(-.13, -.30, 0, .035), footR=(.13, -.40, 0, .035),
                  kneeL=(1, -.55, .42), kneeR=(-1, -.55, .42), footRL='shin', footRR='shin', phone=dict(off=(0, -.25, .01), elbow=1.0), clavL=(9, 8), clavR=(9, 8)),
       pal=dict(top=(.3,.32,.36), bottom=(.06,.08,.13), hair=(.2,.11,.05), shoes=(.6,.6,.6))),
  dict(name='p15_sit_floor_m', pose='sit_floor', seed=15, sex='m', age=31, height=1.80, muscle=.52, weight=.5, top='longsleeve', bottom='jeans',
       hair=dict(kind='short', top=.026, side=.013, front=.028, amp=.005), beard=.4,
       posep=dict(seat=0, pelvis=-20, spine=(4, -3, -4), head=(-12, 2, 5), footL=(.20, -.80, 14), footR=(-.13, -.50, -10), kneeL=(.25, -.4, 1), kneeR=(-.16, -.3, 1),
                  armL=dict(w=(.30, .20, -.03), f=(.4, .7, -.35), p=(0, -.1, -1), e=(.7, .8, .2), curl=(4, 4, 6, 8)),
                  armR=dict(w=(-.17, -.40, .36), f=(.35, -.9, -.2), p=(0, -.2, -1), e=(-.9, .5, -.2), curl=(14, 16, 18, 18))),
       pal=dict(top=(.2,.23,.28), bottom=(.05,.055,.07), hair=(.05,.03,.02), shoes=(.5,.5,.5))),
  dict(name='p16_cheer_m', pose='cheer', seed=16, sex='m', age=27, height=1.79, muscle=.5, weight=.46, top='longsleeve', bottom='jeans', pin_sleeves=(.55, .95),
       hair=dict(kind='short', top=.032, side=.014, front=.034, amp=.007),
       posep=ST(1, look=-20, armL=dict(rel='chest', w=(.30, -.10, .42), f=(.10, -.10, 1), p=(-.3, -1, 0), e=(1, .1, .1), curl=(10, 10, 12, 14)),
                armR=dict(rel='chest', w=(-.32, -.14, .38), f=(-.12, -.15, 1), p=(.3, -1, 0), e=(-1, .1, .1), curl=(50, 55, 55, 55)), clavL=(18, 0), clavR=(18, 0)),
       pal=dict(top=(.06,.09,.16), bottom=(.06,.07,.1), hair=(.07,.04,.02), shoes=(.6,.6,.6))),
]
