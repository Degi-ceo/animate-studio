// Set "birds".
(function () {
  Lib.define('set', 'birds', {
    order: 12,
    describe: 'three birds on a branch singing against the sky (cam "close" = one bird right in your face).',
    anchors: { face: [540, 950] },
    cam: { zoom: { '*': 1.0, close: 1.2 } },
    wideSafe: true,
  }, (E) => {
    const { U, G, T, Wd, UI, S, EP, W, H, X0, XW, PI, INK, clamp, lerp, ease, kf, pop, spring, sstep, pt, guy, heroPose, withPal, palFor, HERO, MODE, skyOf, lightOf, HIP, sofaRoom, bedroomBase, burstBG, branchSky, BG, CAT, MOODS, PROPS, standBase, label, fitText, blink, talk, vis, talkEnv } = E;
    return (ctx, t, sh) => {
      // close-up: the skyline sits lower, so no building block shows under the bird and the captions
      branchSky(ctx, t, skyOf(MODE(sh)), { low: sh.cam === 'close' });
      const B = [['#5AA0E0', 260, 0], ['#E05A6A', 540, 0.12], ['#F2C230', 820, 0.24]];
      if (sh.cam === 'close') { T.bird(ctx, { x: 520, y: 900, s: 5, color: '#E05A6A', sing: Math.max(0, Math.sin(t * 16)), seed: 9 }); T.notes(ctx, 820, 700, t, 1, 5); return; }
      B.forEach(([c, x, d], i) => {
        const k = pop(t, sh.at + 0.06 + d, 0.3), sing = Math.max(0, Math.sin(t * 14 + i * 2));
        ctx.save(); ctx.translate(x, 1100); ctx.scale(k, k); T.bird(ctx, { x: 0, y: -50, s: 2.2, color: c, sing, facing: i === 2 ? -1 : 1, seed: i }); ctx.restore();
        if (k > 0.9) T.notes(ctx, x + 40, 900, t, 1, i);
      });
    };
  });
})();
