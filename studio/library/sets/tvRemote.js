// Set "tvRemote".
// the hero's arm reaching into frame with the remote (turning the TV off/on)
(function () {
  Lib.define('set', 'tvRemote', {
    order: 5,
    describe: 'the hero\'s arm reaches into frame with a remote toward the TV (turning it off/on). Use screen{state:"off"} to turn it off.',
    anchors: { face: [540, 900] },
    cam: { zoom: { '*': 1.0, close: 1.2 }, lockY: 810 },
    tv: true,
    wideSafe: true,
  }, (E) => {
    const { U, G, T, Wd, UI, S, EP, W, H, X0, XW, PI, INK, clamp, lerp, ease, kf, pop, spring, sstep, pt, guy, heroPose, withPal, palFor, HERO, MODE, skyOf, lightOf, HIP, sofaRoom, bedroomBase, burstBG, branchSky, BG, CAT, MOODS, PROPS, standBase, label, fitText, blink, talk, vis, talkEnv } = E;
    return (ctx, t, sh) => {
      Wd.livingBack(ctx, t, { tvY: 480, tvW: 860 });
      const k = ease.outBack(clamp((t - sh.at - 0.1) / 0.3));
      const A = [1240, 2200], Hd = [lerp(1240, 700, k), lerp(2200, 1250, k)];
      G.limb(ctx, T.bez(A, [980, 1900], Hd, 10), { color: palFor(HERO).hoodie, lw: 120, outline: 8, seed: 1420 });
      { const a = Math.atan2(Hd[1] - 1900, Hd[0] - 980); ctx.save(); ctx.translate(Hd[0] - Math.cos(a) * 66, Hd[1] - Math.sin(a) * 66); ctx.rotate(a); G.rrect(ctx, -22, -64, 44, 128, 16, { fill: palFor(HERO).hoodieD, lw: 7, seed: 1422, stroke: INK }); ctx.restore(); } // the sleeve's cuff at the wrist
      ctx.save(); ctx.translate(Hd[0], Hd[1]); ctx.scale(1.8, 1.8); ctx.translate(-Hd[0], -Hd[1]); withPal(HERO, () => { T.hand(ctx, Hd[0], Hd[1], -2.4, 'hold', 1421, T.PAL.skin); PROPS.remote(ctx, Hd, -2.4); PROPS.remote.grip(ctx, Hd, -2.4, 1, T.PAL.skin); }); // palm behind, fingers over the edges ctx.restore();
      Wd.light(ctx, lightOf(MODE(sh)) || 'evening', { x: 540, y: 760, r: 1500, tv: Wd.tvLight(t) });
    };
  });
})();
