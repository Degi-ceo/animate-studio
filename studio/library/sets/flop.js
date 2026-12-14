// Set "flop".
(function () {
  Lib.define('set', 'flop', {
    order: 10,
    describe: 'hero falls backwards stiff like a tree into bed (FLOMP).',
    anchors: { face: [540, 1000] },
    cam: { zoom: { '*': 1.0, close: 1.2 } },
    tags: ['hero'],
    wideSafe: true,
  }, (E) => {
    const { U, G, T, Wd, UI, S, EP, W, H, X0, XW, PI, INK, clamp, lerp, ease, kf, pop, spring, sstep, pt, guy, heroPose, withPal, palFor, HERO, MODE, skyOf, lightOf, HIP, sofaRoom, bedroomBase, burstBG, branchSky, BG, CAT, MOODS, PROPS, standBase, label, fitText, blink, talk, vis, talkEnv } = E;
    return (ctx, t, sh) => {
      Wd.bedroom(ctx, t, skyOf(MODE(sh))); Wd.bedHead(ctx); Wd.pillow(ctx, 300, 1060); Wd.duvet(ctx, 1150); Wd.nightstand(ctx, t, sh.bedClock || '6:05');
      const t0 = sh.at + 0.2, land = t0 + 0.33;
      const fall = t < t0 ? 0 : t < land ? ease.inQuad((t - t0) / (land - t0)) : 1;
      const b = spring(t, land, 3, 7);
      guy(ctx, () => ({ x: 760, y: 1200 - (t > land ? Math.abs(b) * 40 : 0), s: 0.92, rot: -fall * (PI / 2) + (t > land ? b * 0.08 : 0), pose: 'stand', shadow: false, eyes: fall > 0 && fall < 1 ? 'wide' : 'closed', mouth: fall > 0 && fall < 1 ? 'o' : 'smile', brows: 'neutral', armL: pt(-100, 10, 'open', { noSmear: true }), armR: pt(100, 10, 'open', { noSmear: true }) }), t);
      Wd.light(ctx, 'dawn', { x: 800, y: 480, r: 1500 });
    };
  });
})();
