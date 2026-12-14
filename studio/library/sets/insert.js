// Set "insert".
// an object close-up dropping onto the table with a sound word
(function () {
  Lib.define('set', 'insert', {
    order: 18,
    describe: 'object close-up: an object drops onto the coffee table (object: snack | clock | phone | mug; objectLabel for the snack packet).',
    anchors: { face: [560, 1450] },
    cam: { zoom: { '*': 1.9 } },
    wideSafe: true,
  }, (E) => {
    const { U, G, T, Wd, UI, S, EP, W, H, X0, XW, PI, INK, clamp, lerp, ease, kf, pop, spring, sstep, pt, guy, heroPose, withPal, palFor, HERO, MODE, skyOf, lightOf, HIP, sofaRoom, bedroomBase, burstBG, branchSky, BG, CAT, MOODS, PROPS, standBase, label, fitText, blink, talk, vis, talkEnv } = E;
    return (ctx, t, sh) => {
      const mode = MODE(sh);
      sofaRoom(ctx, t, Object.assign({}, sh, { cat: 'none' }), () => {});
      const t0 = sh.at, hit = t0 + 0.38;
      const y = kf(t, [[t0, 900], [hit, 1530, ease.inQuad]]), sq = t > hit ? 1 - 0.3 * Math.exp(-(t - hit) * 8) : 1.12;
      ctx.save(); ctx.translate(560, y); ctx.scale(2 - sq, sq);
      const obj = sh.object || 'snack';
      if (obj === 'clock') { const sh2 = t > hit ? Math.sin(t * 60) * 0.08 : 0; ctx.rotate(sh2); G.ellipse(ctx, 0, -70, 80, 80, { fill: '#E6402E', lw: 6, seed: 1700, stroke: INK }); G.ellipse(ctx, 0, -70, 60, 60, { fill: '#FFF', lw: 4, seed: 1701, stroke: INK }); G.line(ctx, [[0, -70], [0, -112]], { lw: 6, seed: 1702 }); G.line(ctx, [[0, -70], [26, -60]], { lw: 6, seed: 1703 }); for (const sd of [-1, 1]) G.ellipse(ctx, sd * 56, -146, 26, 18, { fill: '#F2B84B', lw: 5, seed: 1704 + sd, stroke: INK }); }
      else if (obj === 'phone') { G.rrect(ctx, -60, -150, 120, 150, 16, { fill: '#1B1A1F', lw: 6, seed: 1710, stroke: INK }); G.rrect(ctx, -50, -140, 100, 130, 8, { fill: '#9FD4FF', lw: 0, seed: 1711 }); }
      else if (obj === 'mug') { G.rrect(ctx, -60, -130, 120, 130, 16, { fill: '#F3EDE2', lw: 6, seed: 1720, stroke: INK }); G.ellipse(ctx, 70, -64, 26, 36, { fill: null, lw: 9, seed: 1721, stroke: INK }); }
      else { G.poly(ctx, [[-60, 0], [-50, -120], [50, -126], [60, 0]], { fill: '#7BC86A', lw: 6, seed: 1310, stroke: INK, step: 14 }); G.text(ctx, sh.objectLabel || 'EMPTY', 0, -50, { size: 26, fam: 'Bungee', color: '#FFF', align: 'center', boil: 0 }); }
      ctx.restore();
      if (t > hit && obj === 'snack') for (let i = 0; i < 14; i++) { const a = -PI * (0.1 + 0.8 * U.hash(i, 30)), v = 300 + U.hash(i, 31) * 500, dt = t - hit; ctx.fillStyle = '#F2C14E'; ctx.beginPath(); ctx.arc(560 + Math.cos(a) * v * dt, 1520 + Math.sin(a) * v * dt + 900 * dt * dt, 9, 0, 2 * PI); ctx.fill(); }
      void mode;
    };
  });
})();
