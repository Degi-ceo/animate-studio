// Set "cat".
(function () {
  Lib.define('set', 'cat', {
    order: 11,
    describe: 'close-up of the grey tabby cat reacting (cat: judging | shocked | facepalm | asleep | watching).',
    anchors: { face: [540, 1080] },
    cam: { zoom: { '*': 1.0, close: 1.25 } },
    wideSafe: true,
  }, (E) => {
    const { U, G, T, Wd, UI, S, EP, W, H, X0, XW, PI, INK, clamp, lerp, ease, kf, pop, spring, sstep, pt, guy, heroPose, withPal, palFor, HERO, MODE, skyOf, lightOf, HIP, sofaRoom, bedroomBase, burstBG, branchSky, BG, CAT, MOODS, PROPS, standBase, label, fitText, blink, talk, vis, talkEnv } = E;
    return (ctx, t, sh) => {
      ctx.fillStyle = '#2B2F55'; ctx.fillRect(X0, 0, XW, H);
      G.rrect(ctx, X0 - 40, 1240, XW + 80, 800, 60, { fill: '#344D5E', lw: 4, seed: 1390, stroke: G.tint('#344D5E', -0.62) });
      const st = sh.cat && CAT[sh.cat] ? sh.cat : 'judging';
      const c = Object.assign({ x: 540, y: 1300, s: 2.0, eyes: 'open', lid: 0.5, mouth: 'flat', look: [0, 0] }, CAT[st]);
      if (st === 'facepalm') { const k = (t - sh.at - 0.15) / 0.22; c.paw = k > 0 ? 'face' : null; c.pawK = ease.outBack(clamp(k)); }
      if (st === 'judging') c.lid = kf(t - sh.at, [[0.2, 0.1], [0.6, 1], [0.9, 0.55]]);
      T.cat(ctx, c);
      Wd.light(ctx, lightOf(MODE(sh)) || 'evening', { x: 540, y: 800, r: 1300 });
    };
  });
})();
