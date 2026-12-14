// Set "kitchen".
(function () {
  Lib.define('set', 'kitchen', {
    order: 6,
    describe: 'kitchen at night, the fridge door swings open, hero stands next to it. note: three short lines on the fridge note.',
    anchors: { face: [860, 1000] },
    cam: { zoom: { medium: 1.25 } }, // the hero is smaller here: matches the stand shots around it
    tags: ['hero'],
    wideSafe: true,
  }, (E) => {
    const { U, G, T, Wd, UI, S, EP, W, H, X0, XW, PI, INK, clamp, lerp, ease, kf, pop, spring, sstep, pt, guy, heroPose, withPal, palFor, HERO, MODE, skyOf, lightOf, HIP, sofaRoom, bedroomBase, burstBG, branchSky, BG, CAT, MOODS, PROPS, standBase, label, fitText, blink, talk, vis, talkEnv } = E;
    return (ctx, t, sh) => {
      const open = sh.open === false ? 0 : clamp((t - sh.at - 0.2) / 0.3);
      Wd.kitchen(ctx, t, open, { note: sh.note });
      guy(ctx, (u) => heroPose(sh, { x: 840, y: 1420, s: 0.95, pose: 'stand' }, u), t);
      if (MODE(sh) !== 'day') Wd.light(ctx, 'fridge', { x: 560, y: 900, r: open > 0 ? 1300 : 700 }); // daytime kitchens are lit by the day
    };
  });
})();
