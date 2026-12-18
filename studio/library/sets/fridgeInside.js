// Set "fridgeInside".
(function () {
  Lib.define('set', 'fridgeInside', {
    order: 7,
    describe: 'POV from inside the fridge looking out at the hero\'s face (big face, shelves around; empty but for one bottle when sceneState.kitchen.fridge is "empty").',
    anchors: { face: [540, 750] },
    cam: { zoom: { '*': 1.0, close: 1.2 } },
    wideSafe: true,
  }, (E) => {
    const { U, G, T, Wd, UI, S, EP, W, H, X0, XW, PI, INK, clamp, lerp, ease, kf, pop, spring, sstep, pt, guy, heroPose, withPal, palFor, HERO, MODE, skyOf, lightOf, HIP, sofaRoom, bedroomBase, burstBG, branchSky, BG, CAT, MOODS, PROPS, standBase, label, fitText, blink, talk, vis, talkEnv } = E;
    return (ctx, t, sh) => {
      ctx.fillStyle = '#1C2140'; ctx.fillRect(X0, 0, XW, H);
      guy(ctx, (u) => heroPose(sh, { x: 540, y: 1260, s: 1.75, pose: 'sit', legsOff: true }, u), t);
      ctx.fillStyle = '#EEF4FA';
      ctx.fillRect(X0, 0, XW, 170); ctx.fillRect(X0, 1560, XW, H - 1560); ctx.fillRect(X0, 0, 110 - X0, H); ctx.fillRect(W - 110, 0, 110 - X0, H);
      G.line(ctx, [[110, 170], [W - 110, 170], [W - 110, 1560], [110, 1560], [110, 170]], { lw: 8, seed: 1371 });
      if (E.KIT.fridge === 'empty') { // sceneState: the same one bottle the kitchen shows, nothing else
        G.rrect(ctx, 760, 1400, 90, 210, 24, { fill: '#BFE3F2', lw: 6, seed: 1372, stroke: INK }); G.rrect(ctx, 782, 1350, 46, 60, 8, { fill: '#4C72B6', lw: 6, seed: 1373, stroke: INK });
      } else {
      G.rrect(ctx, 150, 1440, 130, 200, 14, { fill: '#FFFFFF', lw: 6, seed: 1372, stroke: INK }); G.text(ctx, 'MILK', 215, 1540, { size: 30, fam: 'Bungee', color: '#4C72B6', align: 'center', boil: 0 });
      G.ellipse(ctx, 820, 1530, 130, 60, { fill: '#E6402E', lw: 6, seed: 1373, stroke: INK }); G.rrect(ctx, 420, 1470, 220, 120, 20, { fill: '#F2B84B', lw: 6, seed: 1374, stroke: INK });
      G.rrect(ctx, 240, 80, 160, 130, 12, { fill: '#7BC86A', lw: 6, seed: 1375, stroke: INK }); G.rrect(ctx, 650, 60, 120, 160, 40, { fill: '#FFF3C4', lw: 6, seed: 1376, stroke: INK });
      }
      Wd.light(ctx, 'fridge', { x: 540, y: 800, r: 1100 });
      ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.25; ctx.fillStyle = '#FFF2B0'; ctx.fillRect(X0, 0, XW, H); ctx.restore();
    };
  });
})();
