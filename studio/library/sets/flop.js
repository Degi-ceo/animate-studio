// Set "flop".
(function () {
  Lib.define('set', 'flop', {
    order: 10,
    describe: 'hero flies into bed in an arc and lands flat on his back (FLOMP).',
    anchors: { face: [540, 1000] },
    cam: { zoom: { '*': 1.0, close: 1.2 } },
    tags: ['hero'],
    wideSafe: true,
  }, (E) => {
    const { U, G, T, Wd, UI, S, EP, W, H, X0, XW, PI, INK, clamp, lerp, ease, kf, pop, spring, sstep, pt, guy, heroPose, withPal, palFor, HERO, MODE, skyOf, lightOf, HIP, sofaRoom, bedroomBase, burstBG, branchSky, BG, CAT, MOODS, PROPS, standBase, label, fitText, blink, talk, vis, talkEnv } = E;
    return (ctx, t, sh) => {
      // he flies in from the right in an arc (socks on, shoes off), turns flat in the air and lands on his back,
      // the head on the pillow; the duvet and the body bounce once
      const t0 = sh.at + 0.05, land = t0 + 0.42;
      const p = clamp((t - t0) / (land - t0)), air = t < land;
      const b = spring(t, land, 3, 7), give = t > land ? Math.max(0, b) : 0;
      Wd.bedroom(ctx, t, skyOf(MODE(sh))); Wd.bedHead(ctx); Wd.pillow(ctx, 300, 1060 + give * 10); Wd.duvet(ctx, 1150 + give * 14); Wd.nightstand(ctx, t, sh.bedClock || '6:05');
      const x = lerp(1240, 760, ease.outQuad(p)), y = lerp(960, 1110, p) - Math.sin(p * PI) * 200 - (t > land ? Math.abs(b) * 30 : 0);
      const rot = lerp(-0.45, -PI / 2, ease.inOutQuad(p)) + (t > land ? b * 0.06 : 0);
      const up = air ? 1 : 1 - ease.outCubic(clamp((t - land) / 0.3));
      guy(ctx, () => ({ x, y, s: 0.92, rot, pose: 'stand', shadow: false, shoesOff: true, legBend: air ? 0.35 : 0.15, eyes: air ? 'wide' : 'closed', mouth: air ? 'o' : 'smile', brows: 'neutral',
        armL: pt(lerp(-100, -200, up), lerp(10, -380, up), 'open', { noSmear: true }), armR: pt(lerp(100, 200, up), lerp(10, -380, up), 'open', { noSmear: true }) }), t);
      Wd.light(ctx, 'dawn', { x: 800, y: 480, r: 1500 });
    };
  });
})();
