// Set "sofa".
(function () {
  Lib.define('set', 'sofa', {
    order: 1,
    describe: 'hero sits on the living-room sofa facing camera (coffee table with snacks, optional cat next to him). The default storytime set.',
    anchors: { face: [540, 823] },
    tags: ['hero'],
    tv: true,
    wideSafe: true,
  }, (E) => {
    const { U, G, T, Wd, UI, S, EP, W, H, X0, XW, PI, INK, clamp, lerp, ease, kf, pop, spring, sstep, pt, guy, heroPose, withPal, palFor, HERO, MODE, skyOf, lightOf, HIP, sofaRoom, bedroomBase, burstBG, branchSky, BG, CAT, MOODS, PROPS, standBase, label, fitText, blink, talk, vis, talkEnv } = E;
    return (ctx, t, sh) => sofaRoom(ctx, t, sh, () => guy(ctx, (u) => heroPose(sh, { x: HIP[0], y: HIP[1] + 16, s: 1.25, pose: 'sit', footY: 205 }, u), t));
  });
})();
