// Set "stand".
// consecutive standing shots alternate left and right of centre with a slight lean, so a cut reads as a cut
(function () {
  Lib.define('set', 'stand', {
    order: 2,
    describe: 'hero stands in the living room facing camera (rants, big gestures, standing up).',
    anchors: { face: [540, 1100] },
    tags: ['hero'],
    tv: true,
    wideSafe: true,
  }, (E) => {
    const { U, G, T, Wd, UI, S, EP, W, H, X0, XW, PI, INK, clamp, lerp, ease, kf, pop, spring, sstep, pt, guy, heroPose, withPal, palFor, HERO, MODE, skyOf, lightOf, HIP, sofaRoom, bedroomBase, burstBG, branchSky, BG, CAT, MOODS, PROPS, standBase, label, fitText, blink, talk, vis, talkEnv } = E;
    return (ctx, t, sh) => sofaRoom(ctx, t, Object.assign({}, sh, { cat: sh.cat, _table: false }), () => guy(ctx, (u) => heroPose(sh, standBase(sh, 1620, 1.25), u), t));
  });
})();
