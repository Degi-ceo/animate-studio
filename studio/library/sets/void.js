// Set "void".
(function () {
  Lib.define('set', 'void', {
    order: 14,
    describe: 'hero stands alone on a bold rotating sunburst background (bg colour) - for big reactions, imagination, emphasis.',
    anchors: { face: [540, 1110] },
    tags: ['hero'],
    wideSafe: true,
  }, (E) => {
    const { U, G, T, Wd, UI, S, EP, W, H, X0, XW, PI, INK, clamp, lerp, ease, kf, pop, spring, sstep, pt, guy, heroPose, withPal, palFor, HERO, MODE, skyOf, lightOf, HIP, sofaRoom, bedroomBase, burstBG, branchSky, BG, CAT, MOODS, PROPS, standBase, label, fitText, blink, talk, vis, talkEnv } = E;
    return (ctx, t, sh) => {
      burstBG(ctx, t, BG[sh.bg] || BG.yellow);
      guy(ctx, (u) => heroPose(sh, standBase(sh, 1700, 1.3), u), t);
    };
  });
})();
