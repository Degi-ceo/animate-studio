// Props a hand can hold (action "hold" with prop: remote | phone | mug | snack | bottle | clothes | hoodies). chip is the crisp the
// "eat" action lifts to the mouth: hidden from the writer.
(function () {
  Lib.group('prop', {
    remote: { describe: 'TV remote' },
    phone: { describe: 'phone with a glowing screen' },
    mug: { describe: 'mug of tea or coffee' },
    snack: { describe: 'crisp packet' },
    bottle: { describe: 'sports water bottle' },
    clothes: { describe: 'folded gym clothes (t-shirt and shorts)' },
    hoodies: { describe: 'a stack of folded hoodies, all the hero\'s mustard one' },
    chip: { describe: 'one crisp', hidden: true },
  }, (E) => {
    const { G, PI, INK } = E;
    // grip: a prop the hand really holds is drawn OVER the palm, then the fingertips and the thumb curl over its
    // front edges (fingers on the outer edge, thumb on the inner one), so the hand never shows through it
    const tip = (ctx, x, y, w, h, skin, seed) => G.rrect(ctx, x - w / 2, y - h / 2, w, h, Math.min(w, h) / 2, { fill: skin, lw: 5, seed, stroke: INK });
    const remote = (ctx, Hd, ang) => { ctx.save(); ctx.translate(Hd[0], Hd[1]); ctx.rotate((ang || 0) + PI / 2); G.rrect(ctx, -18, -70, 36, 110, 12, { fill: '#2C2C36', lw: 6, seed: 1200, stroke: INK }); G.ellipse(ctx, 0, -52, 8, 8, { fill: '#FF3A30', lw: 0, seed: 1201 }); ctx.restore(); };
    remote.grip = (ctx, Hd, ang, sd, skin) => {
      ctx.save(); ctx.translate(Hd[0], Hd[1]); ctx.rotate((ang || 0) + PI / 2);
      for (let k = 0; k < 4; k++) tip(ctx, -sd * 11, -14 + k * 13, 26, 17, skin, 1205 + k); // fingers over the outer edge
      tip(ctx, sd * 13, -16, 18, 30, skin, 1209); // thumb along the inner edge
      ctx.restore();
    };
    const phoneProp = (glow) => {
      const f = (ctx, Hd) => { ctx.save(); ctx.translate(Hd[0], Hd[1] - 40); G.rrect(ctx, -42, -78, 84, 150, 14, { fill: '#1B1A1F', lw: 6, seed: 1210, stroke: INK }); G.rrect(ctx, -34, -68, 68, 128, 8, { fill: glow || '#9FD4FF', lw: 0, seed: 1211 }); ctx.restore(); };
      f.grip = (ctx, Hd, ang, sd, skin) => {
        ctx.save(); ctx.translate(Hd[0], Hd[1] - 40);
        for (let k = 0; k < 3; k++) tip(ctx, sd * 42, 22 + k * 17, 22, 15, skin, 1212 + k); // fingers round the outer edge
        tip(ctx, -sd * 40, 34, 18, 32, skin, 1216); // thumb on the inner edge
        ctx.restore();
      };
      return f;
    };
    const chip = (ctx, Hd) => G.ellipse(ctx, Hd[0] + 4, Hd[1] - 30, 20, 15, { fill: '#F2C14E', lw: 5, seed: 1220, stroke: INK });
    const mug = (ctx, Hd) => { ctx.save(); ctx.translate(Hd[0], Hd[1] - 30); G.rrect(ctx, -34, -44, 68, 80, 12, { fill: '#F3EDE2', lw: 6, seed: 1230, stroke: INK }); G.ellipse(ctx, 40, -4, 16, 22, { fill: null, lw: 7, seed: 1231, stroke: INK }); ctx.restore(); };
    // the crisp packet, held by its lower outer corner: the packet sits up and in from the hand
    const bagAt = (Hd, sd = -1) => [Hd[0] - sd * 40, Hd[1] - 30];
    const bag = (ctx, Hd, ang, sd = -1) => { const [cx, cy] = bagAt(Hd, sd); G.poly(ctx, [[cx - 50, cy + 40], [cx - 40, cy - 80], [cx + 40, cy - 84], [cx + 50, cy + 40]], { fill: '#E6402E', lw: 6, seed: 1360, stroke: INK, step: 14 }); };
    bag.grip = (ctx, Hd, ang, sd, skin) => {
      const [cx, cy] = bagAt(Hd, sd), ex = cx + sd * 46; // the outer edge of the packet
      for (let k = 0; k < 3; k++) tip(ctx, ex - sd * 8, cy - 6 + k * 15, 24, 15, skin, 1361 + k); // fingers round the side
      tip(ctx, Hd[0] - sd * 18, cy + 36, 30, 16, skin, 1365); // the thumb under the bottom edge
    };
    // the bottle: held round its middle, fingers over the outer side, the thumb on the inner one
    const bottle = (ctx, Hd) => { ctx.save(); ctx.translate(Hd[0], Hd[1] - 24); G.rrect(ctx, -26, -70, 52, 128, 18, { fill: '#3FA7E0', lw: 6, seed: 1370, stroke: INK }); G.rrect(ctx, -26, -26, 52, 30, 0, { fill: '#FFFFFF', lw: 0, seed: 1371 }); G.rrect(ctx, -17, -96, 34, 30, 7, { fill: '#2A2A33', lw: 5, seed: 1372, stroke: INK }); ctx.restore(); };
    bottle.grip = (ctx, Hd, ang, sd, skin) => {
      for (let k = 0; k < 3; k++) tip(ctx, Hd[0] + sd * 22, Hd[1] - 10 + k * 15, 22, 15, skin, 1373 + k);
      tip(ctx, Hd[0] - sd * 20, Hd[1] - 6, 18, 30, skin, 1377);
    };
    // gym clothes: the hand supports the folded stack from below, fingertips curling up its front edge
    const clothes = (ctx, Hd) => { ctx.save(); ctx.translate(Hd[0], Hd[1] - 48); G.rrect(ctx, -78, -8, 156, 44, 12, { fill: '#2E3D5F', lw: 6, seed: 1380, stroke: INK }); G.rrect(ctx, -70, -54, 140, 50, 12, { fill: '#E6402E', lw: 6, seed: 1381, stroke: INK }); G.line(ctx, [[-30, -46], [30, -46]], { lw: 5, seed: 1382, stroke: '#FFFFFF' }); ctx.restore(); };
    clothes.grip = (ctx, Hd, ang, sd, skin) => { for (let k = -1; k <= 1; k++) tip(ctx, Hd[0] + k * 18, Hd[1] - 16, 17, 24, skin, 1383 + k); };
    // folded hoodies: the same stack, both the hero's mustard hoodie (toon.js P.hoodie), white drawstrings
    const hoodies = (ctx, Hd) => {
      ctx.save(); ctx.translate(Hd[0], Hd[1] - 48);
      G.rrect(ctx, -78, -8, 156, 44, 12, { fill: '#E9A92B', lw: 6, seed: 1390, stroke: INK });
      G.rrect(ctx, -70, -54, 140, 50, 12, { fill: '#E9A92B', lw: 6, seed: 1391, stroke: INK });
      for (const x of [-14, 14]) G.line(ctx, [[x, -46], [x + 2, -22]], { lw: 4, seed: 1392 + x, color: '#FFF4DE', amp: 0.5 });
      ctx.restore();
    };
    hoodies.grip = clothes.grip;
    return { remote, phone: phoneProp(), mug, snack: bag, chip, bottle, clothes, hoodies };
  });
})();
