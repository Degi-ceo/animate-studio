// Props a hand can hold (action "hold" with prop: remote | phone | mug | snack | bottle | clothes). chip is the crisp the
// "eat" action lifts to the mouth: hidden from the writer.
(function () {
  Lib.group('prop', {
    remote: { describe: 'TV remote' },
    phone: { describe: 'phone with a glowing screen' },
    mug: { describe: 'mug of tea or coffee' },
    snack: { describe: 'crisp packet' },
    bottle: { describe: 'sports water bottle' },
    clothes: { describe: 'folded gym clothes (t-shirt and shorts)' },
    chip: { describe: 'one crisp', hidden: true },
  }, (E) => {
    const { G, PI, INK } = E;
    const remote = (ctx, Hd, ang) => { ctx.save(); ctx.translate(Hd[0], Hd[1]); ctx.rotate((ang || 0) + PI / 2); G.rrect(ctx, -18, -70, 36, 110, 12, { fill: '#2C2C36', lw: 6, seed: 1200, stroke: INK }); G.ellipse(ctx, 0, -52, 8, 8, { fill: '#FF3A30', lw: 0, seed: 1201 }); ctx.restore(); };
    const phoneProp = (glow) => (ctx, Hd) => { ctx.save(); ctx.translate(Hd[0], Hd[1] - 40); G.rrect(ctx, -42, -78, 84, 150, 14, { fill: '#1B1A1F', lw: 6, seed: 1210, stroke: INK }); G.rrect(ctx, -34, -68, 68, 128, 8, { fill: glow || '#9FD4FF', lw: 0, seed: 1211 }); ctx.restore(); };
    const chip = (ctx, Hd) => G.ellipse(ctx, Hd[0] + 4, Hd[1] - 30, 20, 15, { fill: '#F2C14E', lw: 5, seed: 1220, stroke: INK });
    const mug = (ctx, Hd) => { ctx.save(); ctx.translate(Hd[0], Hd[1] - 30); G.rrect(ctx, -34, -44, 68, 80, 12, { fill: '#F3EDE2', lw: 6, seed: 1230, stroke: INK }); G.ellipse(ctx, 40, -4, 16, 22, { fill: null, lw: 7, seed: 1231, stroke: INK }); ctx.restore(); };
    const bag = (ctx, Hd) => G.poly(ctx, [[Hd[0] - 50, Hd[1] + 40], [Hd[0] - 40, Hd[1] - 80], [Hd[0] + 40, Hd[1] - 84], [Hd[0] + 50, Hd[1] + 40]], { fill: '#E6402E', lw: 6, seed: 1360, stroke: INK, step: 14 });
    const bottle = (ctx, Hd) => { ctx.save(); ctx.translate(Hd[0], Hd[1] - 46); G.rrect(ctx, -26, -70, 52, 128, 18, { fill: '#3FA7E0', lw: 6, seed: 1370, stroke: INK }); G.rrect(ctx, -26, -26, 52, 30, 0, { fill: '#FFFFFF', lw: 0, seed: 1371 }); G.rrect(ctx, -17, -96, 34, 30, 7, { fill: '#2A2A33', lw: 5, seed: 1372, stroke: INK }); ctx.restore(); };
    const clothes = (ctx, Hd) => { ctx.save(); ctx.translate(Hd[0], Hd[1] - 20); G.rrect(ctx, -78, -8, 156, 44, 12, { fill: '#2E3D5F', lw: 6, seed: 1380, stroke: INK }); G.rrect(ctx, -70, -54, 140, 50, 12, { fill: '#E6402E', lw: 6, seed: 1381, stroke: INK }); G.line(ctx, [[-30, -46], [30, -46]], { lw: 5, seed: 1382, stroke: '#FFFFFF' }); ctx.restore(); };
    return { remote, phone: phoneProp(), mug, snack: bag, chip, bottle, clothes };
  });
})();
