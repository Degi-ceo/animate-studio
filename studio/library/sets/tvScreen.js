// Set "tvScreen".
(function () {
  Lib.define('set', 'tvScreen', {
    order: 4,
    describe: 'full-frame close-up of the TV screen (use screen{}).',
    anchors: { face: [540, 930] },
    cam: { zoom: { '*': 1.0, close: 1.2 }, lockY: 930 },
    tv: true,
    wideSafe: true,
  }, (E) => {
    const { U, G, T, Wd, UI, S, EP, W, H, X0, XW, PI, INK, clamp, lerp, ease, kf, pop, spring, sstep, pt, guy, heroPose, withPal, palFor, HERO, MODE, skyOf, lightOf, HIP, sofaRoom, bedroomBase, burstBG, branchSky, BG, CAT, MOODS, PROPS, standBase, label, fitText, blink, talk, vis, talkEnv } = E;
    return (ctx, t, sh) => { ctx.fillStyle = '#2E3D5F'; ctx.fillRect(X0, 0, XW, H); Wd.tv(ctx, 30, 640, 1020, t); Wd.light(ctx, 'night', { x: 540, y: 930, r: 1300, tv: Wd.tvLight(t) }); };
  });
})();
