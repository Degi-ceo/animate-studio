// Set "outside".
// outside: street / park, the hero standing
(function () {
  Lib.define('set', 'outside', {
    order: 17,
    describe: 'hero stands outside on a path between trees (day or night sky).',
    anchors: { face: [540, 1120] },
    tags: ['hero'],
    wideSafe: true,
  }, (E) => {
    const { U, G, T, Wd, UI, S, EP, W, H, X0, XW, PI, INK, clamp, lerp, ease, kf, pop, spring, sstep, pt, guy, heroPose, withPal, palFor, HERO, MODE, skyOf, lightOf, HIP, sofaRoom, bedroomBase, burstBG, branchSky, BG, CAT, MOODS, PROPS, standBase, label, fitText, blink, talk, vis, talkEnv } = E;
    return (ctx, t, sh) => {
      const mode = MODE(sh);
      Wd.sky(ctx, X0, 0, XW, 1450, skyOf(mode), t);
      ctx.fillStyle = mode === 'day' ? '#7BBF6A' : '#3E5A48'; ctx.fillRect(X0, 1350, XW, H);
      G.line(ctx, [[X0, 1350], [X0 + XW, 1350]], { lw: 6, seed: 1600 });
      ctx.fillStyle = mode === 'day' ? '#BFB6A6' : '#5E5A66'; ctx.beginPath(); ctx.moveTo(380, 1350); ctx.lineTo(700, 1350); ctx.lineTo(900, H); ctx.lineTo(180, H); ctx.fill();
      for (const [x, s] of X0 ? [[X0 + 180, 0.9], [130, 1], [950, 0.8], [W - X0 - 200, 1.1]] : [[130, 1], [950, 0.8]]) { G.rrect(ctx, x - 20 * s, 1050, 40 * s, 320, 10, { fill: '#6B4A32', lw: 6, seed: 1601 + x, stroke: INK }); G.ellipse(ctx, x, 980, 150 * s, 170 * s, { fill: mode === 'day' ? '#5FAF6A' : '#2F5A3E', lw: 6, seed: 1603 + x, stroke: INK }); }
      guy(ctx, (u) => heroPose(sh, { x: 540, y: 1580, s: 1.0, pose: 'stand' }, u), t);
      const lm = lightOf(mode);
      if (lm) Wd.light(ctx, lm, { x: 540, y: 900, r: 1500 });
    };
  });
})();
