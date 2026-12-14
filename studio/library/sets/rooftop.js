// Set "rooftop": the hero on a flat city roof under the sky (the plugin docs/LIBRARY.md walks through).
// Everything a set needs is in this one file: the manifest tells the writer, the validator, the camera and
// the app about it; the factory returns how to draw it on the 1080 x 1920 stage.
(function () {
  Lib.define('set', 'rooftop', {
    order: 19,
    describe: 'hero stands on a flat city rooftop at the parapet, skyline and water tanks behind (big decisions, night thoughts, "I need air").',
    anchors: { face: [540, 1080] },
    tags: ['hero', 'outdoor'],
    wideSafe: true, // the sky, skyline and roof are drawn across the landscape bleed (X0 .. X0 + XW)
  }, (E) => {
    const { G, Wd, H, X0, XW, INK, guy, heroPose, standBase, MODE, skyOf, lightOf } = E;
    // a fixed skyline: [x, width, height] of each building, left to right across the bleed
    const CITY = []; for (let x = X0 - 40, i = 0; x < X0 + XW + 40; i++) { const w = 120 + ((i * 53) % 90), h = 260 + ((i * 97) % 380); CITY.push([x, w, h, i]); x += w + 14; }
    return (ctx, t, sh) => {
      const mode = MODE(sh), night = mode !== 'day';
      Wd.sky(ctx, X0, 0, XW, 1400, skyOf(mode), t);
      for (const [x, w, h, i] of CITY) {
        G.rrect(ctx, x, 1300 - h, w, h + 40, 4, { fill: night ? '#2C3354' : '#8C9BB8', lw: 4, seed: 1800 + i, stroke: INK, weight: false });
        if (night) for (let r = 0; r < Math.floor(h / 70); r++) for (let c = 0; c < Math.floor(w / 40); c++) if ((i * 7 + r * 3 + c) % 4 === 0) { ctx.fillStyle = '#FFE38A'; ctx.fillRect(x + 12 + c * 40, 1330 - h + r * 70, 16, 24); }
      }
      // water tank on stilts
      G.rrect(ctx, 760, 760, 200, 220, 30, { fill: '#9A5F36', lw: 6, seed: 1850, stroke: INK });
      for (const lx of [780, 920]) G.rrect(ctx, lx, 970, 18, 220, 4, { fill: '#5E4030', lw: 5, seed: 1851 + lx, stroke: INK });
      // roof and parapet
      ctx.fillStyle = '#6E6A78'; ctx.fillRect(X0, 1300, XW, H - 1300);
      G.rrect(ctx, X0 - 20, 1280, XW + 40, 60, 8, { fill: '#8E8898', lw: 6, seed: 1860, stroke: INK });
      guy(ctx, (u) => heroPose(sh, standBase(sh, 1640, 1.15), u), t);
      const lm = lightOf(mode);
      if (lm) Wd.light(ctx, lm, { x: 540, y: 950, r: 1500 });
    };
  });
})();
