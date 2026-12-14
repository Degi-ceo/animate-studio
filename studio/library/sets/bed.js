// Set "bed".
(function () {
  Lib.define('set', 'bed', {
    order: 8,
    describe: 'hero sits up in bed under the duvet, bedroom with curtains and a bedside alarm clock (bedClock text).',
    anchors: { face: [440, 860] },
    cam: { keep: { bedClock: [870, 950, 1050, 1060] } }, // a shot that shows the time keeps the alarm clock in frame
    tags: ['hero'],
    wideSafe: true,
  }, (E) => {
    const { U, G, T, Wd, UI, S, EP, W, H, X0, XW, PI, INK, clamp, lerp, ease, kf, pop, spring, sstep, pt, guy, heroPose, withPal, palFor, HERO, MODE, skyOf, lightOf, HIP, sofaRoom, bedroomBase, burstBG, branchSky, BG, CAT, MOODS, PROPS, standBase, label, fitText, blink, talk, vis, talkEnv } = E;
    return (ctx, t, sh) => {
      bedroomBase(ctx, t, sh);
      guy(ctx, (u) => heroPose(sh, { x: 440, y: 1240, s: 1.15, pose: 'sit', legsOff: true }, u), t);
      Wd.duvet(ctx, 1230);
      Wd.nightstand(ctx, t, sh.bedClock || '6:07');
      if (MODE(sh) !== 'day') Wd.light(ctx, 'late', { x: 440, y: 900, r: 1100 });
      if (sh.action === 'phone') { ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.45; const g = ctx.createRadialGradient(440, 840, 40, 440, 840, 520); g.addColorStop(0, '#9FD4FF'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(X0, 0, XW, H); ctx.restore(); }
    };
  });
})();
