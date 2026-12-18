// Set "insert".
// an object close-up dropping onto the table with a sound word
(function () {
  Lib.define('set', 'insert', {
    order: 18,
    describe: 'object close-up: an object drops onto a surface in the room the hero is in (object: snack | clock | phone | mug | bottle; objectLabel for the snack packet; clock shows clockText, e.g. "6:00"; room: bedroom | living | kitchen, default the room of the previous hero shot).',
    anchors: { face: [560, 1450] },
    cam: { zoom: { '*': 1.9 } },
    wideSafe: true,
  }, (E) => {
    const { U, G, T, Wd, UI, S, EP, W, H, X0, XW, PI, INK, clamp, lerp, ease, kf, pop, spring, sstep, pt, guy, heroPose, withPal, palFor, HERO, MODE, skyOf, lightOf, HIP, sofaRoom, bedroomBase, burstBG, branchSky, BG, CAT, MOODS, PROPS, standBase, label, fitText, blink, talk, vis, talkEnv } = E;
    // which room we are in: given, or that of the last shot with the hero in it
    const ROOM = { bed: 'bedroom', bedEmpty: 'bedroom', flop: 'bedroom', kitchen: 'kitchen', fridgeInside: 'kitchen' };
    const roomOf = (sh) => {
      if (sh.room) return sh.room;
      const i = S.SHOTS.indexOf(sh);
      for (let k = i - 1; k >= 0; k--) { const q = S.SHOTS[k]; if (['insert', 'card', 'cat', 'birds', 'void', 'twoShot'].includes(q.scene)) continue; return ROOM[q.scene] || 'living'; }
      return 'living';
    };
    // the time it shows: given, else the last time shown on screen (a red clock or the bedside clock)
    const clockText = (sh) => {
      if (sh.clockText || sh.clock) return String(sh.clockText || sh.clock).replace(/\s*(AM|PM)$/i, '');
      const i = S.SHOTS.indexOf(sh);
      for (let k = i - 1; k >= 0; k--) { const q = S.SHOTS[k]; if (q.bedClock || q.clock) return String(q.bedClock || q.clock).replace(/\s*(AM|PM)$/i, ''); }
      return '6:00';
    };
    return (ctx, t, sh) => {
      const mode = MODE(sh), room = roomOf(sh);
      if (room === 'bedroom') { // the nightstand close-up: wall and a bedside lamp, no empty bed (it read as a lost hero)
        Wd.bedroom(ctx, t, skyOf(mode));
        G.rrect(ctx, 323, 1380, 34, 150, 8, { fill: '#5B4636', lw: 5, seed: 1760, stroke: INK });
        G.poly(ctx, [[255, 1390], [425, 1390], [390, 1250], [290, 1250]], { fill: mode === 'day' ? '#EADFC8' : '#F6D98A', lw: 6, seed: 1761, stroke: INK });
        if (mode !== 'day') Wd.light(ctx, 'late', { x: 340, y: 1330, r: 460 });
      }
      else if (room === 'kitchen') Wd.kitchen(ctx, t, 0, { noteDy: 200, note: E.KIT.note, fridge: E.KIT.fridge }); // close-up: the note sits below the HUD
      else sofaRoom(ctx, t, Object.assign({}, sh, { cat: 'none' }), () => {});
      if (room !== 'living') { // a nightstand top / kitchen counter to land on
        G.rrect(ctx, X0 - 20, 1520, XW + 40, 520, 18, { fill: room === 'bedroom' ? '#A86A3E' : '#D9C9A8', lw: 6, seed: 1730, stroke: INK });
        G.line(ctx, [[X0, 1560], [X0 + XW, 1560]], { lw: 4, seed: 1731, stroke: 'rgba(40,20,10,0.35)' });
      }
      if (MODE(sh) !== 'day' && room === 'bedroom') Wd.light(ctx, 'late', { x: 560, y: 1300, r: 900 });
      // a short pop-in drop (90 px above the surface): the object is on screen from the first frame, never through the HUD
      const t0 = sh.at, hit = t0 + 0.22;
      const y = kf(t, [[t0, 1440], [hit, 1530, ease.inQuad]]), sq = t > hit ? 1 - 0.3 * Math.exp(-(t - hit) * 8) : 1.12;
      const grow = 0.6 + 0.4 * ease.outBack(clamp((t - t0) / 0.22));
      const obj = sh.object || 'snack';
      // crumbs fly out to the sides from behind the packet: never over its label
      if (t > hit && obj === 'snack') for (let i = 0; i < 14; i++) { const sd = i % 2 ? 1 : -1, a = -PI / 2 + sd * PI * (0.18 + 0.3 * U.hash(i, 30)), v = 300 + U.hash(i, 31) * 500, dt = t - hit; ctx.fillStyle = '#F2C14E'; ctx.beginPath(); ctx.arc(560 + sd * 70 + Math.cos(a) * v * dt, 1480 + Math.sin(a) * v * dt + 900 * dt * dt, 9, 0, 2 * PI); ctx.fill(); }
      ctx.save(); ctx.translate(560, y); ctx.scale((2 - sq) * grow, sq * grow);
      if (obj === 'clock') { // a digital alarm clock showing the time of the story, ringing as it lands
        const ring = t > hit ? Math.sin(t * 60) * 0.06 : 0, on = Math.floor((t - t0) * 2.5) % 2 === 0;
        ctx.rotate(ring);
        G.rrect(ctx, -150, -190, 300, 190, 30, { fill: '#2A2A33', lw: 7, seed: 1700, stroke: INK });
        G.rrect(ctx, -124, -164, 248, 116, 14, { fill: '#120F14', lw: 4, seed: 1701, stroke: INK });
        G.text(ctx, clockText(sh), 0, -82, { size: 78, fam: 'Bungee', color: on || t < hit ? '#FF3A30' : '#8A1E1A', align: 'center', boil: 0 });
        G.rrect(ctx, -60, -214, 120, 26, 10, { fill: '#F2B84B', lw: 5, seed: 1702, stroke: INK }); // snooze bar
        for (const sd of [-1, 1]) G.rrect(ctx, sd * 110 - 18, -6, 36, 18, 6, { fill: '#2A2A33', lw: 5, seed: 1704 + sd, stroke: INK });
        if (t > hit) for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) { const r = 190 + k * 34 + ((t * 120) % 34); G.line(ctx, [[sd * r * 0.9, -150 - k * 6], [sd * (r + 26) * 0.9, -170 - k * 10]], { lw: 7, seed: 1706 + k, stroke: '#FFD23F' }); }
      }
      else if (obj === 'bottle') { G.rrect(ctx, -46, -220, 92, 220, 30, { fill: '#3FA7E0', lw: 6, seed: 1740, stroke: INK }); G.rrect(ctx, -30, -262, 60, 48, 10, { fill: '#2A2A33', lw: 5, seed: 1741, stroke: INK }); G.rrect(ctx, -46, -150, 92, 50, 0, { fill: '#FFFFFF', lw: 0, seed: 1742 }); }
      else if (obj === 'phone') { G.rrect(ctx, -60, -150, 120, 150, 16, { fill: '#1B1A1F', lw: 6, seed: 1710, stroke: INK }); G.rrect(ctx, -50, -140, 100, 130, 8, { fill: '#9FD4FF', lw: 0, seed: 1711 }); }
      else if (obj === 'mug') { G.rrect(ctx, -60, -130, 120, 130, 16, { fill: '#F3EDE2', lw: 6, seed: 1720, stroke: INK }); G.ellipse(ctx, 70, -64, 26, 36, { fill: null, lw: 9, seed: 1721, stroke: INK }); }
      else { // the packet: its label fitted to the packet with an ink outline, so it reads at a glance
        G.poly(ctx, [[-60, 0], [-50, -120], [50, -126], [60, 0]], { fill: '#7BC86A', lw: 6, seed: 1310, stroke: INK, step: 14 });
        fitText(ctx, sh.objectLabel || 'EMPTY', 0, -50, 30, 92, { fam: 'Bungee', color: '#FFF', stroke: INK, strokeW: 7, boil: 0 });
      }
      ctx.restore();
      void mode;
    };
  });
})();
