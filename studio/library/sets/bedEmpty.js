// Set "bedEmpty".
(function () {
  Lib.define('set', 'bedEmpty', {
    order: 9,
    describe: 'a perfectly made empty bed; little "Z"s fly away out of it (lost sleep). bedClock text on the alarm clock.',
    anchors: { face: [540, 900] },
    cam: { zoom: { '*': 1.0, close: 1.2 } },
    wideSafe: true,
  }, (E) => {
    const { U, G, T, Wd, UI, S, EP, W, H, X0, XW, PI, INK, clamp, lerp, ease, kf, pop, spring, sstep, pt, guy, heroPose, withPal, palFor, HERO, MODE, skyOf, lightOf, HIP, sofaRoom, bedroomBase, burstBG, branchSky, BG, CAT, MOODS, PROPS, standBase, label, fitText, blink, talk, vis, talkEnv } = E;
    return (ctx, t, sh) => {
      Wd.bedroom(ctx, t, skyOf(MODE(sh))); Wd.bedHead(ctx); Wd.pillow(ctx); Wd.duvet(ctx, 1120); Wd.nightstand(ctx, t, sh.bedClock || '6:00');
      const k = clamp((t - sh.at - 0.2) / 0.9);
      for (let i = 0; i < 3; i++) {
        const kk = clamp(k * 1.3 - i * 0.15); if (kk >= 1) continue;
        const x = lerp(440 + i * 40, 820 - i * 30, ease.inOutQuad(kk)), y = lerp(960 - i * 50, 420 + i * 40, ease.inOutQuad(kk)) + Math.sin(t * 9 + i) * 14;
        ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 6 + i) * 0.2);
        for (const sd of [-1, 1]) { ctx.save(); ctx.rotate(sd * (0.3 + 0.4 * Math.sin(t * 30))); G.ellipse(ctx, sd * 46, -20, 30, 14, { fill: '#FFFFFF', lw: 5, seed: 1300 + i + sd, stroke: INK }); ctx.restore(); }
        G.text(ctx, 'Z', 0, 30, { size: 90 - i * 14, fam: 'Bungee', color: '#FFFFFF', stroke: INK, strokeW: 12, align: 'center', boil: 0.4 });
        ctx.restore();
      }
      if (MODE(sh) !== 'day') Wd.light(ctx, 'dawn', { x: 800, y: 480, r: 1500 });
    };
  });
})();
