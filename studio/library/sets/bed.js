// Set "bed".
(function () {
  Lib.define('set', 'bed', {
    order: 8,
    describe: 'hero in bed under the duvet: sits up, or pose: "lie" (asleep / can\'t get up: head on the pillow, duvet to the chin). Bedroom with curtains and a bedside alarm clock (bedClock text).',
    anchors: { face: [440, 860], lie: [440, 965] },
    cam: { keep: { bedClock: [870, 950, 1050, 1060] } }, // a shot that shows the time keeps the alarm clock in frame
    tags: ['hero'],
    wideSafe: true,
  }, (E) => {
    const { U, G, T, Wd, UI, S, EP, W, H, X0, XW, PI, INK, clamp, lerp, ease, kf, pop, spring, sstep, pt, guy, heroPose, withPal, palFor, HERO, MODE, skyOf, lightOf, HIP, sofaRoom, bedroomBase, burstBG, branchSky, BG, CAT, MOODS, PROPS, standBase, label, fitText, blink, talk, vis, talkEnv } = E;
    return (ctx, t, sh) => {
      bedroomBase(ctx, t, sh);
      // reaching for the alarm: he turns to it and his open hand lands on the snooze button on top of the clock
      const reachK = (u) => (sh.action === 'reach' ? ease.outBack(clamp((u - sh.at) / 0.4)) : 0);
      const toClock = (u) => { if (sh.action !== 'reach') return {}; const k = reachK(u); return Object.assign(sh.turn == null ? { turn: 0.5 } : {}, { armR: pt(lerp(110, 452, k), lerp(-10, -224, k), 'open', { fa: 0.35, noSmear: true }) }); };
      Wd.nightstand(ctx, t, sh.bedClock || '6:07', { press: reachK(t) > 0.95 }); // drawn first: the reaching hand goes over it
      if (sh.pose === 'lie') { // lying down: the head rests on the pillow, the duvet is pulled up to the chin
        guy(ctx, (u) => Object.assign(heroPose(sh, { x: 440, y: 1330, s: 1.15, pose: 'sit', legsOff: true }, u), { tilt: 0.16, armL: null, armR: null, crossed: false }), t);
        Wd.duvet(ctx, 1072);
        G.line(ctx, [[90, 1120], [300, 1100], [560, 1128], [800, 1104]], { lw: 5, color: 'rgba(20,30,70,0.45)', seed: 1077 }); // the duvet's fold
      } else {
        guy(ctx, (u) => Object.assign(heroPose(sh, { x: 440, y: 1240, s: 1.15, pose: 'sit', legsOff: true }, u), toClock(u)), t);
        Wd.duvet(ctx, 1230);
      }
      if (MODE(sh) !== 'day') Wd.light(ctx, 'late', { x: 440, y: 900, r: 1100 });
      if (sh.action === 'phone') { ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.45; const g = ctx.createRadialGradient(440, 840, 40, 440, 840, 520); g.addColorStop(0, '#9FD4FF'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(X0, 0, XW, H); ctx.restore(); }
    };
  });
})();
