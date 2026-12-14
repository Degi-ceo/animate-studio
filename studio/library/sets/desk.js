// Set "desk".
// a desk with a laptop (work, studying, gaming, scrolling)
(function () {
  Lib.define('set', 'desk', {
    order: 16,
    describe: 'hero sits at a desk with a laptop (work, study, gaming, doom-scrolling). Default action: type.',
    anchors: { face: [540, 830] },
    tags: ['hero'],
    wideSafe: true,
  }, (E) => {
    const { U, G, T, Wd, UI, S, EP, W, H, X0, XW, PI, INK, clamp, lerp, ease, kf, pop, spring, sstep, pt, guy, heroPose, withPal, palFor, HERO, MODE, skyOf, lightOf, HIP, sofaRoom, bedroomBase, burstBG, branchSky, BG, CAT, MOODS, PROPS, standBase, label, fitText, blink, talk, vis, talkEnv } = E;
    return (ctx, t, sh) => {
      const mode = MODE(sh);
      ctx.fillStyle = '#D9E2EC'; ctx.fillRect(X0, 0, XW, H);
      ctx.fillStyle = '#CDD7E3'; for (let x = -Math.ceil(-X0 / 140) * 140; x < W - X0; x += 140) ctx.fillRect(x, 0, 60, 1200);
      Wd.window(ctx, 640, 260, 320, 380, skyOf(mode), t, 1500);
      G.rrect(ctx, 90, 320, 360, 260, 8, { fill: '#F7F1E6', lw: 5, seed: 1510, stroke: G.tint('#F7F1E6', -0.6), weight: false });
      ['#FFE36A', '#9FD4FF', '#FF9FB8'].forEach((c, i) => { ctx.save(); ctx.translate(150 + i * 110, 400 + (i % 2) * 70); ctx.rotate((i - 1) * 0.08); G.rrect(ctx, -44, -40, 88, 84, 4, { fill: c, lw: 4, seed: 1511 + i, stroke: G.tint(c, -0.6), weight: false }); ctx.restore(); });
      ctx.fillStyle = '#8A93A6'; ctx.fillRect(X0, 1240, XW, H - 1240);
      const sd = (!sh.action || sh.action === 'idle') ? Object.assign({}, sh, { action: 'type' }) : sh;
      guy(ctx, (u) => heroPose(sd, { x: 540, y: 1180, s: 1.15, pose: 'sit', legsOff: true }, u), t);
      // desk + laptop (in front of him)
      G.rrect(ctx, X0 - 20, 1250, XW + 40, 90, 14, { fill: '#B8794A', lw: 6, seed: 1520, stroke: INK });
      G.rrect(ctx, 40, 1330, 60, 600, 8, { fill: '#9A5F36', lw: 6, seed: 1521, stroke: INK }); G.rrect(ctx, W - 100, 1330, 60, 600, 8, { fill: '#9A5F36', lw: 6, seed: 1522, stroke: INK });
      ctx.save(); ctx.translate(540, 1250);
      G.poly(ctx, [[-230, 0], [-200, -260], [200, -260], [230, 0]], { fill: '#3A3F4E', lw: 6, seed: 1523, stroke: INK, step: 30 });
      G.text(ctx, '', 0, -120, { size: 30 });
      G.ellipse(ctx, 0, -130, 26, 26, { fill: '#E7ECF3', lw: 0, seed: 1524 });
      ctx.restore();
      G.rrect(ctx, 760, 1170, 80, 90, 14, { fill: '#F3EDE2', lw: 6, seed: 1525, stroke: INK });
      const lm = lightOf(mode);
      if (lm) Wd.light(ctx, lm === 'dawn' ? 'dawn' : 'late', { x: 540, y: 950, r: 1200 });
      ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = lm ? 0.4 : 0.15; const g = ctx.createRadialGradient(540, 1000, 40, 540, 1000, 560); g.addColorStop(0, '#9FD4FF'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(X0, 0, XW, H); ctx.restore();
    };
  });
})();
