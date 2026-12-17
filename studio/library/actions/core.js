// Actions: what the arms (and body) do, in the hero's local units (hips at 0, shoulders at y -170, head ~ -290).
// Each returns arm targets pt(x, y, hand, extra) and face/body overrides for the local time lt in the shot.
(function () {
  Lib.group('action', {
    idle: { describe: 'hands resting' },
    hold: { describe: 'holds a prop (prop: remote | phone | mug | snack | bottle | clothes)' },
    point_up: { describe: 'raises ONE finger ("just one")' },
    point: { describe: 'points to the side' },
    point_viewer: { describe: 'points at the viewer' },
    shrug: { describe: 'shrugs, palms up' },
    facepalm: { describe: 'hand on face' },
    hands_head: { describe: 'both hands on head (panic)' },
    cheer: { describe: 'both fists up' },
    heart: { describe: 'hand on heart (sincere)' },
    wave: { describe: 'waves' },
    thumbs_up: { describe: 'thumbs up' },
    fist_shake: { describe: 'shakes a fist' },
    rant: { describe: 'wild ranting gestures' },
    arms_crossed: { describe: 'arms crossed' },
    thinking: { describe: 'hand on chin' },
    phone: { describe: 'looks down at a glowing phone' },
    eat: { describe: 'eats crisps from a bag in a loop' },
    drink: { describe: 'sips from a mug' },
    mash: { describe: 'mashes the remote button' },
    type: { describe: 'types on a laptop' },
    yawn_stretch: { describe: 'big yawn and stretch' },
    lean_back: { describe: 'leans back, hands behind head' },
    reach: { describe: 'reaches to the side' },
    hug_self: { describe: 'hugs himself, shivering' },
    salute: { describe: 'salutes' },
    hands_hips: { describe: 'hands on hips (confident, smug, "told you")' },
    hands_pockets: { describe: 'hands in the hoodie pocket (casual, awkward, sad)' },
    scratch_head: { describe: 'scratches the back of his head (confused, unsure)' },
    rub_neck: { describe: 'rubs the back of his neck (sheepish, embarrassed)' },
    hand_hip: { describe: 'one hand on the hip, the other free to gesture (talking, sassy)' },
    arms_behind: { describe: 'hands behind his back (innocent, guilty, waiting)' },
  }, (E) => {
    const { U, G, T, PI, INK, clamp, lerp, ease, kf, pop, spring, sstep, pt, PROPS } = E;
    const { remote, chip, mug, snack: bag } = PROPS, phoneProp = () => PROPS.phone;
    return {
      idle: (o) => ({ armL: pt(-110, -10), armR: pt(110, -10) }),
      hold: (o) => ({ armL: pt(-110, -10), armR: pt(100, -60, 'hold', { prop: PROPS[o.prop] || remote }) }),
      point_up: (o, lt) => { const up = kf(lt, [[0, 0], [0.1, -0.25], [0.28, 1, ease.outBack]]); return { armL: o.prop ? pt(-80, -60, 'hold', { prop: PROPS[o.prop] }) : pt(-110, -10), armR: pt(lerp(110, 150, clamp(up)), lerp(-10, -380, up), up > 0.6 ? 'one' : 'fist', { fa: -PI / 2 - 0.1, bend: 0.2 }) }; },
      point: (o, lt) => ({ armL: pt(-110, -10), armR: pt(260, -270, 'point', { fa: -0.3 + Math.sin(lt * 9) * 0.04, bend: -0.2 }) }),
      point_viewer: (o, lt) => ({ armsFront: true, armL: pt(-110, -10), armR: pt(70, -220 + Math.sin(lt * 10) * 8, 'point', { fa: -PI / 2 - 0.2 }) }),
      shrug: () => ({ armL: pt(-220, -230, 'open'), armR: pt(220, -230, 'open'), brows: 'up', tilt: 0.1 }),
      facepalm: () => ({ armsFront: true, armL: pt(-110, -10), armR: pt(5, -305, 'open', { bend: 0.6, fa: -1.9, noSmear: true }), eyes: 'closed', tilt: 0.12 }), // the palm over the forehead and eyes, in front of the face
      hands_head: (o, lt) => ({ armL: pt(-120, -380 + Math.sin(lt * 18) * 8, 'open', { bend: -0.5 }), armR: pt(120, -380 + Math.cos(lt * 18) * 8, 'open', { bend: -0.5 }) }),
      cheer: (o, lt) => ({ armL: pt(-170, -440 + Math.sin(lt * 14) * 20, 'fist'), armR: pt(170, -440 + Math.cos(lt * 14) * 20, 'fist') }),
      heart: () => ({ armsFront: true, armL: pt(-110, -10), armR: pt(-28, -128, 'flat', { bend: 0.55, fa: PI - 0.25, noSmear: true }) }), // the flat palm laid on the left of the chest, fingers across it
      wave: (o, lt) => ({ armL: pt(-110, -10), armR: pt(200 + Math.sin(lt * 12) * 40, -380, 'open', { noSmear: true }) }),
      thumbs_up: (o) => ({ armL: pt(-110, -10), armR: pt(o.cam === 'close' || o.cam === 'face' ? 125 : 160, -200, 'thumb') }), // closer to the body in close-ups: it stays in frame
      fist_shake: (o, lt) => ({ armL: pt(-120, -30, 'fist'), armR: pt(170 + Math.sin(lt * 26) * 22, -300 + Math.cos(lt * 26) * 22, 'fist', { noSmear: true }) }),
      rant: (o, lt) => ({ armL: pt(-200 + Math.sin(lt * 18) * 30, -300 + Math.cos(lt * 18) * 40, 'open', { noSmear: true }), armR: pt(150, -260 + Math.sin(lt * 11) * 30, 'point', { fa: -PI / 2 - 0.4, noSmear: true }) }),
      arms_crossed: () => ({ crossed: true, brows: 'angry' }),
      thinking: () => ({ armsFront: true, armL: pt(-20, -96, 'fist', { bend: 0.3 }), armR: pt(34, -205, 'fist', { bend: 0.5, fa: -PI / 2 }), look: [0.6, -0.6] }), // the fist props the chin, in front of the face; the other arm under the elbow
      phone: () => ({ armLLast: true, armR: pt(40, -84, 'hold', { prop: phoneProp(), noSmear: true }), armL: pt(-10, -146, 'point', { fa: -0.35, bend: 0.3, noSmear: true }), look: [0, 0.8] }), // the left index finger taps the screen, over the phone
      eat: (o, lt) => { const c = (lt * 1.6) % 1, m = c < 0.5 ? ease.inOutQuad(c / 0.5) : 1 - ease.inOutQuad((c - 0.5) / 0.5); return { mouth: m > 0.8 ? 'o' : 'chew', lipsync: false, armsFront: true, armR: pt(lerp(150, 26, m), lerp(-20, -232, m), 'fist', { propFront: m > 0.3 ? chip : null, bend: 0.4, noSmear: true }), armL: pt(-120, -40, 'hold', { prop: bag }) }; }, // the crisp goes to the mouth in front of the face
      drink: (o, lt) => { const m = clamp(Math.sin(lt * 2) * 1.2); return { armR: pt(lerp(120, 30, m), lerp(-60, -240, m), 'hold', { propFront: mug, noSmear: true }), armL: pt(-110, -10) }; },
      mash: (o, lt) => { const j = Math.sin(lt * 60) * 12; return { armsFront: true, lean: 0.06, look: [0, 0.4], armR: pt(40, -110 + j, 'fist', { noSmear: true, prop: remote }), armL: pt(-40, -100 - j, 'thumb', { noSmear: true }) }; },
      type: (o, lt) => ({ armsFront: true, look: [0, 0.5], armL: pt(-70, -60 + Math.max(0, Math.sin(lt * 30)) * -14, 'open', { noSmear: true }), armR: pt(70, -60 + Math.max(0, Math.sin(lt * 30 + 1.7)) * -14, 'open', { noSmear: true }) }),
      yawn_stretch: (o, lt) => { const y = clamp(lt / 0.35); return { mouth: 'yawn', eyes: 'closed', lipsync: false, sy: 1 + 0.08 * y, armL: pt(-120, lerp(-40, -520, y), 'fist', { bend: 0.1 }), armR: pt(120, lerp(-40, -520, y), 'fist', { bend: 0.1 }) }; },
      lean_back: (o, lt) => { const k = ease.outCubic(clamp(lt / 0.5)); return { y: 30 * k, sy: 1 - 0.08 * k, tilt: 0.08 * k, armL: pt(-112, -392, 'fist', { bend: -0.85, noSmear: true }), armR: pt(112, -392, 'fist', { bend: -0.85, noSmear: true }) }; }, // elbows out wide, the fists show at the back of the head
      reach: (o, lt) => { const k = ease.outBack(clamp(lt / 0.4)); return { armL: pt(-110, -10), armR: pt(lerp(110, 320, k), lerp(-10, -200, k), 'open'), lean: -0.05 * k }; },
      hug_self: () => ({ armsFront: true, armL: pt(80, -150, 'open', { noSmear: true }), armR: pt(-80, -140, 'open', { noSmear: true }), tremble: true }),
      // resting poses (also the varied "idle", see lib.js IDLE_VARIANTS): the posed arm is noSmear, so the
      // talk gestures leave it where it is; a free arm still moves with the words
      hands_hips: () => ({ armL: pt(-112, -44, 'fist', { bend: 0.95, noSmear: true }), armR: pt(112, -44, 'fist', { bend: 0.95, noSmear: true }) }),
      hand_hip: () => ({ armL: pt(-112, -44, 'fist', { bend: 0.95, noSmear: true }), armR: pt(118, -16) }),
      hands_pockets: () => ({ pocketOver: true, armL: pt(-54, -50, 'none', { bend: 0.22, noSmear: true }), armR: pt(54, -50, 'none', { bend: 0.22, noSmear: true }) }),
      scratch_head: (o, lt) => ({ armsFront: false, tilt: 0.07, look: [0.5, -0.55], armL: pt(-110, -10), armR: pt(96 + Math.sin(lt * 16) * 7, -372 + Math.cos(lt * 16) * 6, 'open', { bend: 0.55, fa: -2.2, noSmear: true }) }),
      rub_neck: (o, lt) => ({ tilt: -0.06, look: [-0.45, 0.35], armL: pt(-110, -10), armR: pt(46, -262 + Math.sin(lt * 7) * 9, 'open', { bend: 0.8, fa: -2.6, noSmear: true }) }),
      arms_behind: () => ({ armsBehind: true, armL: pt(-74, -6, 'none', { bend: 0.75, noSmear: true }), armR: pt(74, -6, 'none', { bend: 0.75, noSmear: true }) }), // drawn behind the body: the elbows show at the sides
      salute: () => ({ armsFront: true, armL: pt(-110, -10), armR: pt(118, -330, 'flat', { bend: 0.75, fa: -2.55, noSmear: true }) }), // a straight flat hand, fingertips at the temple
    };
  });
})();
