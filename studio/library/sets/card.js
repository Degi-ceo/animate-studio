// Set "card".
// a full-screen title card (SEASON 2, 3 HOURS LATER, ...): the big text comes from shot.card
(function () {
  Lib.define('set', 'card', {
    order: 15,
    describe: 'full-screen text card like a TV title (card.big, card.sub, card.bg) - "3 HOURS LATER", "SEASON 2".',
    anchors: { face: [540, 960] },
    cam: { zoom: { '*': 1.0, close: 1.2 } },
    wideSafe: true,
  }, (E) => {
    const { U, G, T, Wd, UI, S, EP, W, H, X0, XW, PI, INK, clamp, lerp, ease, kf, pop, spring, sstep, pt, guy, heroPose, withPal, palFor, HERO, MODE, skyOf, lightOf, HIP, sofaRoom, bedroomBase, burstBG, branchSky, BG, CAT, MOODS, PROPS, standBase, label, fitText, blink, talk, vis, talkEnv } = E;
    return (ctx, t, sh) => {
      const c = sh.card || {}, cols = BG[c.bg || 'dark'] || BG.dark;
      const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, cols[1]); g.addColorStop(1, G.tint(cols[1], -0.35)); ctx.fillStyle = g; ctx.fillRect(X0, 0, XW, H);
      const k = clamp((t - sh.at) / 0.35);
      ctx.save(); ctx.translate(W / 2, 840); ctx.scale(lerp(1.15, 1, ease.outCubic(k)), lerp(1.15, 1, ease.outCubic(k))); // full alpha: a faded fill over its own stroke reads muddy
      fitText(ctx, c.big || '...', 0, 0, 150, W - 160, { fam: 'Bungee', color: '#FFFFFF', stroke: INK, strokeW: 16 });
      ctx.restore();
      if (c.sub && t > sh.at + 0.3) { // pops in at full alpha (a fade made the yellow read dark brown over the stroke)
        const p = clamp((t - sh.at - 0.3) / 0.18), s = 1 + 0.18 * Math.sin(p * PI);
        ctx.save(); ctx.translate(W / 2, 1000); ctx.scale(s, s);
        fitText(ctx, c.sub, 0, 0, 70, W - 200, { fam: 'Bungee', color: c.subColor || '#FFD23F', stroke: INK, strokeW: 6 });
        ctx.restore();
      }
    };
  });
})();
