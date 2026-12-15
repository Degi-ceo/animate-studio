// Body motions over the shot (local time lt).
(function () {
  Lib.group('motion', {
    none: { describe: 'still' },
    plop: { describe: 'drops from above onto the seat (sofa/bed)' },
    jump: { describe: 'hops' },
    slump: { describe: 'slowly slides down, defeated' },
    tremble: { describe: 'shakes' },
    bounce: { describe: 'bounces excitedly' },
    stand_up: { describe: 'springs up (use with stand)' },
    nod: { describe: 'nods' },
    freeze: { describe: 'frozen still, colour drains (awkward silence)' },
  }, (E) => {
    const { U, G, T, PI, INK, clamp, lerp, ease, kf, pop, spring, sstep, pt, PROPS } = E;
    return {
      none: () => ({}),
      // cannonball: knees tucked and arms up while falling, then knees and arms settle after the landing
      plop: (lt) => {
        const land = 0.45;
        if (lt < land) { const k = ease.inQuad(clamp(lt / land)); return { y: lerp(-900, 0, k), sy: 1.12, sx: 0.9, eyes: 'wide', mouth: 'o', knees: [0.9, 0.9], armL: pt(-210, -400, 'open', { noSmear: true }), armR: pt(210, -400, 'open', { noSmear: true }) }; }
        const sq = spring(lt, land, 2.6, 6), u = ease.outCubic(clamp((lt - land) / 0.25)), kn = 0.9 * (1 - u);
        const r = { sy: 1 - 0.28 * sq, sx: 1 + 0.24 * sq, knees: [kn, kn] };
        if (u < 1) { r.armL = pt(lerp(-210, -110, u), lerp(-400, -10, u), 'open', { noSmear: true }); r.armR = pt(lerp(210, 110, u), lerp(-400, -10, u), 'open', { noSmear: true }); }
        return r;
      },
      jump: (lt) => { const k = Math.sin(clamp(lt / 0.5) * PI); return { y: -260 * k, sy: 1 + 0.12 * k, sx: 1 - 0.08 * k }; },
      slump: (lt) => { const k = ease.outCubic(clamp(lt / 0.8)); return { y: 70 * k, sy: 1 - 0.14 * k, lean: 0.12 * k, tilt: 0.2 * k, slouch: k }; }, // the hips roll with the torso
      tremble: (lt) => ({ x: Math.sin(lt * 70) * 5 }),
      bounce: (lt) => ({ y: -Math.abs(Math.sin(lt * 7)) * 30, sy: 1 + 0.04 * Math.sin(lt * 14) }),
      stand_up: (lt) => { const st = spring(lt, 0, 2.4, 6); return { sy: 1 + 0.18 * st, sx: 1 - 0.12 * st }; },
      nod: (lt) => ({ tilt: Math.sin(lt * 8) * 0.06 }),
      freeze: () => ({ still: true, lookFixed: true }),
    };
  });
})();
