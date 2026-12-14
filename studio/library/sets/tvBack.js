// Set "tvBack".
(function () {
  Lib.define('set', 'tvBack', {
    order: 3,
    describe: 'over-the-shoulder from behind the sofa: the back of the hero\'s head and the TV on the wall (use screen{} for what is on it).',
    anchors: { face: [540, 900] },
    cam: { zoom: { '*': 1.0, close: 1.25 }, lockY: 810 },
    tv: true,
    wideSafe: true,
  }, (E) => {
    const { U, G, T, Wd, UI, S, EP, W, H, X0, XW, PI, INK, clamp, lerp, ease, kf, pop, spring, sstep, pt, guy, heroPose, withPal, palFor, HERO, MODE, skyOf, lightOf, HIP, sofaRoom, bedroomBase, burstBG, branchSky, BG, CAT, MOODS, PROPS, standBase, label, fitText, blink, talk, vis, talkEnv } = E;
    return (ctx, t, sh) => {
      const mode = MODE(sh);
      Wd.livingBack(ctx, t, { tvY: 480, tvW: 860 });
      Wd.sofaBack(ctx, 1480);
      if (sh.blanket) G.poly(ctx, [[260, 1920], [300, 1380], [420, 1180], [540, 1150], [660, 1180], [780, 1380], [820, 1920]], { fill: '#4C72B6', lw: 7, seed: 1350, stroke: INK, step: 20 });
      else withPal(HERO, () => T.guyBack(ctx, { x: 540, y: 1480, s: 1.35, tilt: ['shocked', 'panic', 'sad'].includes(sh.mood) ? 0.1 * clamp((t - sh.at) / 0.4) : 0 }));
      Wd.light(ctx, mode === 'day' ? 'evening' : mode, { x: 540, y: 760, r: 1400, tv: Wd.tvLight(t) });
    };
  });
})();
