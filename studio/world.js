// Sets: living room (front + reverse), TV and its show, kitchen + fridge, bedroom, sky, lights.
(function () {
  const U = globalThis.U, G = globalThis.G, T = globalThis.Toon, S = globalThis.SCORE;
  const { clamp, lerp, ease } = U;
  const INK = T.INK;
  // sets are drawn on a 1080 x 1920 stage; walls and floors reach BL px past its sides when the film is
  // landscape (studio/library/formats.js), so a 16:9 camera never sees the edge of the room
  const W = 1080, H = 1920;
  const FMT = globalThis.Lib && Lib.formats ? Lib.formats[S && S.FORMAT] || Lib.formatFor(G.W, G.H) : null;
  const BL = FMT ? FMT.bleed : 0, X0 = -BL, XW = W + 2 * BL, X1 = W + BL;
  const from = (x, step) => x - Math.ceil(BL / step) * step; // first repeat of a pattern, left of the stage
  const Wd = {};
  const o6 = (fill, seed, extra) => Object.assign({ fill, lw: 3.5, seed, stroke: fill && fill[0] === '#' ? G.tint(fill, -0.62) : INK, amp: 0.4, weight: false }, extra || {});

  // ---------- the sky outside (by clock time of the story) ----------
  Wd.sky = (ctx, x, y, w, h, mode, t) => {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    const C = { evening: ['#2B3A72', '#6B5C9A'], night: ['#0D1230', '#1E2550'], late: ['#141A3E', '#2D2F62'], dawn: ['#6C7BC0', '#F7A98A'], morning: ['#8FC6F0', '#FFE3B0'] }[mode];
    g.addColorStop(0, C[0]); g.addColorStop(1, C[1]);
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    if (mode === 'night' || mode === 'late' || mode === 'evening') {
      ctx.fillStyle = '#FFF6D8';
      for (let i = 0; i < 14; i++) { const sx = x + U.hash(i, 3) * w, sy = y + U.hash(i, 4) * h * 0.6, tw = 0.5 + 0.5 * Math.sin(t * 3 + i); ctx.globalAlpha = 0.5 + 0.5 * tw; ctx.fillRect(sx, sy, 4, 4); }
      ctx.globalAlpha = 1;
      G.ellipse(ctx, x + w * 0.72, y + h * 0.24, 34, 34, o6('#FFF3C4', 801, { lw: 4 }));
    }
    if (mode === 'dawn' || mode === 'morning') G.ellipse(ctx, x + w * 0.3, y + h * (mode === 'dawn' ? 0.86 : 0.35), 60, 60, o6('#FFD45A', 802, { lw: 4 }));
    // rooftops
    ctx.fillStyle = mode === 'morning' ? '#7B86A8' : mode === 'dawn' ? '#5B4E78' : '#0A0D22';
    ctx.beginPath(); ctx.moveTo(x, y + h);
    const R = [[0, 0.72], [0.18, 0.72], [0.18, 0.62], [0.36, 0.62], [0.36, 0.78], [0.55, 0.78], [0.55, 0.58], [0.66, 0.5], [0.77, 0.58], [0.77, 0.7], [1, 0.7]];
    for (const [a, b] of R) ctx.lineTo(x + a * w, y + b * h);
    ctx.lineTo(x + w, y + h); ctx.fill();
    if (mode !== 'morning') { ctx.fillStyle = '#FFD86A'; for (let i = 0; i < 5; i++) if (U.hash(i, 9) > 0.4) ctx.fillRect(x + (0.05 + i * 0.19) * w, y + 0.8 * h, 14, 18); }
  };
  Wd.window = (ctx, x, y, w, h, mode, t, seed = 810) => {
    G.rrect(ctx, x - 16, y - 16, w + 32, h + 32, 10, o6('#F7F1E6', seed));
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); Wd.sky(ctx, x, y, w, h, mode, t); ctx.restore();
    G.rrect(ctx, x, y, w, h, 4, { fill: null, lw: 6, seed: seed + 1, stroke: INK });
    G.line(ctx, [[x + w / 2, y], [x + w / 2, y + h]], { lw: 10, color: '#F7F1E6', seed: seed + 2, amp: 0 });
    G.line(ctx, [[x, y + h * 0.45], [x + w, y + h * 0.45]], { lw: 10, color: '#F7F1E6', seed: seed + 3, amp: 0 });
    G.rrect(ctx, x - 30, y + h + 10, w + 60, 26, 8, o6('#F7F1E6', seed + 4));
  };

  // ---------- snacks pile up on the coffee table across the night ----------
  Wd.snackLevel = () => 1;
  Wd.coffeeTable = (ctx, x, y, w, lvl, seed = 820) => {
    G.rrect(ctx, x, y, w, 40, 12, o6('#B8794A', seed));
    for (const sd of [0, 1]) G.rrect(ctx, x + 30 + sd * (w - 90), y + 36, 30, 120, 6, o6('#9A5F36', seed + 1 + sd));
    const items = [
      (cx) => { G.poly(ctx, [[cx - 40, y], [cx - 34, y - 90], [cx + 34, y - 90], [cx + 40, y]], o6('#E6402E', seed + 5, { step: 14 })); G.text(ctx, 'CRISPS', cx, y - 40, { size: 20, fam: 'Bungee', color: '#FFE36A', align: 'center', boil: 0 }); },
      (cx) => { G.rrect(ctx, cx - 18, y - 70, 36, 70, 10, o6('#3FA0E0', seed + 6)); G.rrect(ctx, cx - 18, y - 58, 36, 16, 3, { fill: '#FFF', lw: 0, seed: 1 }); },
      (cx) => { G.ellipse(ctx, cx, y - 14, 60, 20, o6('#F3EDE2', seed + 7)); for (let k = 0; k < 5; k++) G.ellipse(ctx, cx - 36 + k * 18, y - 22 - (k % 2) * 8, 12, 10, o6('#F2C14E', seed + 8 + k, { lw: 4 })); },
      (cx) => { G.rrect(ctx, cx - 50, y - 34, 100, 34, 8, o6('#F7D9A8', seed + 13)); G.rrect(ctx, cx - 50, y - 44, 100, 12, 5, o6('#D9482B', seed + 14)); },
      (cx) => { for (let k = 0; k < 3; k++) { G.rrect(ctx, cx - 40 + k * 28, y - 60, 22, 60, 8, o6(['#7BC86A', '#E8718D', '#F2B84B'][k], seed + 15 + k)); } },
    ];
    for (let i = 0; i < Math.min(lvl, items.length); i++) items[i](x + 90 + i * (w - 180) / 4);
    if (lvl >= 4) { ctx.fillStyle = '#F2C14E'; for (let k = 0; k < 12; k++) { ctx.beginPath(); ctx.arc(x + U.hash(k, 21) * w, y - 2 + U.hash(k, 22) * 6, 6, 0, Math.PI * 2); ctx.fill(); } }
  };

  // ---------- the living room, facing the sofa (the TV is behind the camera) ----------
  Wd.livingFront = (ctx, t, mode, o = {}) => {
    ctx.fillStyle = '#DCE1D8'; ctx.fillRect(X0, 0, XW, H); // cool sage-grey wall: the mustard hoodie pops off it
    ctx.fillStyle = '#D0D7CC'; for (let x = from(0, 90); x < X1; x += 90) ctx.fillRect(x, 0, 40, 1100);
    if (BL) Wd.wideFront(ctx, t, mode, o);
    Wd.window(ctx, 90, 330, 330, 400, o.sky || mode, t);
    // picture frame + shelf
    G.rrect(ctx, 640, 380, 220, 170, 6, o6('#3D7A74', 830)); G.ellipse(ctx, 750, 470, 50, 40, o6('#F2B84B', 831, { lw: 4 }));
    G.rrect(ctx, 600, 640, 300, 22, 6, o6('#9A5F36', 832));
    for (let k = 0; k < 5; k++) G.rrect(ctx, 620 + k * 34, 560, 28, 80, 4, o6(['#D9482B', '#4C72B6', '#F2B84B', '#7BC86A', '#E8718D'][k], 833 + k, { lw: 4 }));
    G.ellipse(ctx, 850, 610, 30, 30, o6('#7BC86A', 839)); G.rrect(ctx, 830, 610, 40, 30, 6, o6('#C8664F', 840));
    // floor lamp
    G.rrect(ctx, 990, 420, 12, 760, 4, o6('#2A2A33', 841)); G.poly(ctx, [[940, 420], [1050, 420], [1020, 330], [970, 330]], o6('#F6E7B8', 842, { step: 16 }));
    // floor
    ctx.fillStyle = '#B5784B'; ctx.fillRect(X0, 1330, XW, H - 1330);
    ctx.strokeStyle = 'rgba(70,35,15,0.35)'; ctx.lineWidth = 4; for (let y = 1380; y < H; y += 70) { ctx.beginPath(); ctx.moveTo(X0, y); ctx.lineTo(X1, y); ctx.stroke(); }
    G.line(ctx, [[X0, 1330], [X1, 1330]], { lw: 6, seed: 843, amp: 0.3 });
    // sofa back
    G.rrect(ctx, 70, 860, 940, 330, 60, o6('#3F5B6E', 844));
    for (let k = 0; k < 2; k++) G.rrect(ctx, 120 + k * 430, 900, 410, 280, 50, o6('#557489', 845 + k));
    if (o.sofaOnly) return;
  };
  // the sofa's seat + arms + rug: drawn AFTER Guy sits (it hides his hips edge)
  Wd.sofaFront = (ctx, t, o = {}) => {
    G.rrect(ctx, 70, 1170, 940, 210, 40, o6('#344D5E', 850));
    G.rrect(ctx, 110, 1150, 860, 70, 30, o6('#557489', 851));
    for (const sd of [0, 1]) G.rrect(ctx, sd ? 920 : 30, 1000, 130, 380, 50, o6('#344D5E', 852 + sd));
    G.ellipse(ctx, 540, 1700, 480, 120, o6('#CDD3C7', 855));
    G.ellipse(ctx, 540, 1700, 380, 80, { fill: null, lw: 5, stroke: '#AEB5A7', seed: 856, amp: 0.5 });
    if (o.table !== false) Wd.coffeeTable(ctx, 200, 1560, 680, o.snacks != null ? o.snacks : Wd.snackLevel(t), 860);
  };

  // ---------- the TV and its show "BAKE OR BREAK" (drawn in a 960×540 box) ----------
  // what is on the TV: the pipeline sets Wd.tvAt(t) -> [state, localT, episodeNo, pressAt] and Wd.TV texts
  Wd.TV = { show: 'BAKE OR BREAK', dialog: ['Are you still watching?', 'Continue watching', 'Back'], next: 'S1 : E2', cliff: 'TO BE CONTINUED...', big: 'SEASON 2', sub: 'COMING NEXT YEAR',
    credits: ['BAKE OR BREAK', '', 'Head Baker ........ PAUL', 'Cake ........ ITSELF', 'Fire ........ ALSO ITSELF', 'Snacks ........ YOU', 'Sleep ........ NOT FEATURED'] };
  Wd.tvAt = null;
  Wd.tvState = (t) => {
    if (Wd.tvAt) return Wd.tvAt(t);
    if (t < 8.95) return ['show', t, 14];
    if (t < 10.75) return ['dialog', t - 8.95, 13, 99];
    if (t < 17.3) return ['show', t - 10.75, 1];
    if (t < 19.55) return ['cliff', t - 17.3, 1];
    if (t < 21.3) return ['fire', t - 19.55, 1];
    if (t < 26.35) return ['countdown', t - 21.3, 1];
    if (t < 36.4) return ['show', t, t < 32 ? 4 : 9];
    if (t < 42.6) return ['dialog', t - 36.4, 9, 42.2 - 36.4];
    if (t < 50.95) return ['show', t, t < 48 ? 12 : 14];
    if (t < 53.6) return ['survive', t - 50.95, 14];
    if (t < 54.95) return ['credits', t - 53.6, 14];
    if (t < 60.85) return ['season2', t - 54.95, 14];
    return ['off', t - 60.85, 14];
  };
  // what the TV throws on the room: [colour, brightness]
  Wd.tvLight = (t) => {
    const [st, lt] = Wd.tvState(t);
    if (st === 'fire') return ['#FF8A3A', 1.3 + 0.25 * Math.sin(lt * 25)];
    if (st === 'dialog' || st === 'credits') return ['#7C84C8', 0.55];
    if (st === 'countdown') return ['#9A7FA8', 0.65];
    if (st === 'cliff') return [lt > 1.2 ? '#B08A60' : '#FFB8D0', lt > 1.2 ? 0.6 : 1];
    if (st === 'season2') return ['#C83A50', 0.8];
    if (st === 'survive') return ['#FFE08A', 1.2];
    if (st === 'off') return ['#000000', Math.max(0, 1 - lt * 4) * 0.8];
    return ['#FFB8D0', 1];
  };

  function cake(ctx, x, y, s, burnt) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    G.rrect(ctx, -110, 0, 220, 22, 8, o6('#F3EDE2', 870)); G.rrect(ctx, -14, 20, 28, 50, 4, o6('#F3EDE2', 871)); G.rrect(ctx, -70, 64, 140, 16, 6, o6('#F3EDE2', 872));
    const tiers = [[-100, -80, 200, 80, '#FF9FB8'], [-74, -150, 148, 70, '#FFF1D6'], [-50, -210, 100, 60, '#FF9FB8']];
    tiers.forEach(([tx, ty, tw, th, c], i) => {
      G.rrect(ctx, tx, ty, tw, th, 14, o6(burnt ? '#5A3B30' : c, 873 + i));
      if (!burnt) for (let k = 0; k < 5; k++) G.ellipse(ctx, tx + 18 + k * (tw - 36) / 4, ty + 6, 12, 14, { fill: '#FFFFFF', lw: 0, seed: 880 + k + i * 5 });
    });
    G.rrect(ctx, -6, -262, 12, 52, 4, o6('#7BC8F0', 890));
    G.ellipse(ctx, 8, -255, 9, 9, o6('#E6402E', 891, { lw: 3 }));
    ctx.restore();
    return y - 210 * s;
  }
  function flames(ctx, x, y, t, s) {
    for (let k = 0; k < 7; k++) {
      const ph = t * 9 + k * 1.7, h = (110 + 60 * Math.sin(ph)) * s, xx = x + (k - 3) * 34 * s;
      G.poly(ctx, [[xx - 30 * s, y], [xx - 18 * s, y - h * 0.5], [xx + Math.sin(ph * 1.3) * 14, y - h], [xx + 18 * s, y - h * 0.45], [xx + 30 * s, y]], o6(k % 2 ? '#FF8A1F' : '#FFC23A', 900 + k, { lw: 5, step: 14 }));
    }
  }
  function baker(ctx, x, y, s, t, mood) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    const panic = mood === 'panic', cheer = mood === 'cheer';
    const ah = panic || cheer ? -150 + Math.sin(t * 20) * 14 : 40;
    for (const sd of [-1, 1]) G.limb(ctx, [[sd * 60, 110], [sd * 100, (110 + ah) / 2], [sd * (panic ? 90 : 80), ah]], { color: '#FFFFFF', lw: 30, outline: 5, seed: 910 + sd });
    G.rrect(ctx, -70, 80, 140, 220, 40, o6('#FFFFFF', 913));
    G.ellipse(ctx, 0, 20, 64, 66, o6('#E0A880', 914));
    G.rrect(ctx, -46, -90, 92, 70, 20, o6('#FFFFFF', 915)); G.ellipse(ctx, -30, -90, 34, 30, o6('#FFFFFF', 916)); G.ellipse(ctx, 30, -90, 34, 30, o6('#FFFFFF', 917));
    for (const sd of [-1, 1]) { if (panic) G.ellipse(ctx, sd * 22, 10, 14, 18, o6('#FFF', 918 + sd, { lw: 4 })); ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(sd * 22, 12, panic ? 5 : 7, 0, Math.PI * 2); ctx.fill(); }
    if (panic) G.ellipse(ctx, 0, 52, 18, 22, o6('#5B1E24', 920, { lw: 4 })); else G.line(ctx, [[-24, 44], [0, 58], [24, 44]], { lw: 6, seed: 921 });
    ctx.restore();
  }
  function showBG(ctx, t, tint) {
    ctx.fillStyle = '#FFC3D2'; ctx.fillRect(0, 0, 960, 540);
    ctx.fillStyle = '#FFB0C4'; for (let k = -4; k < 14; k++) { ctx.beginPath(); ctx.moveTo(k * 90 + (t * 20) % 90, 0); ctx.lineTo(k * 90 + 45 + (t * 20) % 90, 0); ctx.lineTo(k * 90 - 200 + (t * 20) % 90, 540); ctx.lineTo(k * 90 - 245 + (t * 20) % 90, 540); ctx.fill(); }
    ctx.fillStyle = '#FFF3E6'; ctx.fillRect(0, 430, 960, 110); G.line(ctx, [[0, 430], [960, 430]], { lw: 5, seed: 930, amp: 0.3 });
    if (tint) { ctx.fillStyle = tint; ctx.fillRect(0, 0, 960, 540); }
  }
  function logo(ctx, ep) {
    G.rrect(ctx, 24, 22, 250, 64, 14, o6('#E6402E', 932, { lw: 4 }));
    G.text(ctx, Wd.TV.show, 149, 66, { size: 26, fam: 'Bungee', color: '#FFF', align: 'center', boil: 0 });
    G.text(ctx, 'S1:E' + ep, 930, 60, { size: 28, fam: 'Bungee', color: '#FFFFFF', align: 'right', stroke: INK, strokeW: 6, boil: 0 });
  }

  Wd.tvScreen = (ctx, t) => { // in 960×540 units, clipped by the caller
    const [st, lt, ep, press] = Wd.tvState(t);
    if (st === 'show' || st === 'cliff') {
      showBG(ctx, lt); cake(ctx, 420, 360, 1); baker(ctx, 740, 200, 1, lt, 'happy'); logo(ctx, ep);
      if (st === 'cliff' && lt > 1.2) {
        const k = clamp((lt - 1.2) / 0.25);
        ctx.fillStyle = `rgba(90,60,20,${0.5 * k})`; ctx.fillRect(0, 0, 960, 540);
        ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 960, 70 * k); ctx.fillRect(0, 540 - 70 * k, 960, 70 * k);
        G.text(ctx, Wd.TV.cliff, lerp(-300, 480, ease.outBack(k)), 300, { size: 62, fam: 'Bungee', color: '#FFD23A', stroke: '#000', strokeW: 12, align: 'center', boil: 0 });
      }
    } else if (st === 'fire') {
      showBG(ctx, lt, `rgba(255,90,0,${0.25 + 0.1 * Math.sin(lt * 20)})`);
      const top = cake(ctx, 420, 360, 1.05, lt > 0.6); flames(ctx, 420, top + 30, lt, 1.15);
      baker(ctx, 740, 210, 1, lt, 'panic');
      ctx.fillStyle = 'rgba(60,60,60,0.5)'; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(420 + Math.sin(lt * 2 + i) * 60, top - 140 - ((lt * 120 + i * 40) % 200), 40 + i * 6, 0, Math.PI * 2); ctx.fill(); }
      logo(ctx, ep);
    } else if (st === 'countdown') {
      ctx.fillStyle = '#12121C'; ctx.fillRect(0, 0, 960, 540);
      ctx.save(); ctx.translate(40, 70); ctx.scale(0.5, 0.5); showBG(ctx, 0, 'rgba(255,90,0,0.25)'); const top = cake(ctx, 420, 360, 1.05, true); flames(ctx, 420, top + 30, lt, 1.15); baker(ctx, 740, 210, 1, lt, 'panic'); ctx.restore();
      G.rrect(ctx, 40, 70, 480, 270, 6, { fill: null, lw: 5, stroke: '#FFFFFF', seed: 940, amp: 0 });
      G.text(ctx, 'Next episode', 40, 400, { size: 32, fam: 'Inter', weight: 800, color: '#9AA0B8', boil: 0 });
      G.text(ctx, Wd.TV.next, 40, 450, { size: 44, fam: 'Bungee', color: '#FFF', boil: 0 });
      const n = Math.max(0, 5 - Math.floor((lt - 0.2) / 0.98)), fr = (((lt - 0.2) / 0.98) % 1 + 1) % 1;
      ctx.lineWidth = 18; ctx.strokeStyle = '#333'; ctx.beginPath(); ctx.arc(740, 250, 110, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#FF3A30'; ctx.beginPath(); ctx.arc(740, 250, 110, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(lt / 5)); ctx.stroke();
      const sc = 1 + 0.3 * Math.max(0, 1 - fr * 4);
      ctx.save(); ctx.translate(740, 250); ctx.scale(sc, sc); G.text(ctx, String(n), 0, 50, { size: 140, fam: 'Bungee', color: '#FFF', align: 'center', boil: 0 }); ctx.restore();
      G.text(ctx, 'Playing in ' + n + '...', 740, 440, { size: 30, fam: 'Inter', weight: 800, color: '#9AA0B8', align: 'center', boil: 0 });
      if (lt > 4.85) { ctx.save(); ctx.globalAlpha = clamp((lt - 4.85) / 0.15); showBG(ctx, 0); cake(ctx, 420, 360, 1); baker(ctx, 740, 200, 1, lt, 'happy'); logo(ctx, 2); ctx.restore(); }
    } else if (st === 'dialog') {
      showBG(ctx, 0); cake(ctx, 420, 360, 1); baker(ctx, 740, 200, 1, 0, 'happy'); logo(ctx, ep);
      const k = clamp(lt / 0.3);
      ctx.fillStyle = `rgba(8,8,16,${0.86 * k})`; ctx.fillRect(0, 0, 960, 540);
      ctx.save(); ctx.globalAlpha *= k; ctx.translate(480, 270); ctx.scale(lerp(0.8, 1, ease.outBack(k)), lerp(0.8, 1, ease.outBack(k)));
      G.text(ctx, Wd.TV.dialog[0], 0, -70, { size: 50, fam: 'Inter', weight: 800, color: '#FFFFFF', align: 'center', boil: 0 });
      const pressed = lt >= press && lt < press + 0.25;
      ctx.save(); if (pressed) ctx.scale(0.92, 0.92);
      G.rrect(ctx, -230, -10, 460, 76, 10, { fill: pressed ? '#FFD23A' : '#FFFFFF', lw: 0, seed: 950, amp: 0 });
      G.text(ctx, Wd.TV.dialog[1], 0, 40, { size: 32, fam: 'Inter', weight: 800, color: '#111', align: 'center', boil: 0 });
      ctx.restore();
      G.rrect(ctx, -230, 84, 460, 76, 10, { fill: 'rgba(255,255,255,0.15)', lw: 0, seed: 951, amp: 0 });
      G.text(ctx, Wd.TV.dialog[2], 0, 134, { size: 32, fam: 'Inter', weight: 800, color: '#DDD', align: 'center', boil: 0 });
      ctx.restore();
    } else if (st === 'survive') {
      showBG(ctx, lt); cake(ctx, 420, 360, 1); baker(ctx, 740, 200, 1, lt, 'cheer'); logo(ctx, ep);
      const k = clamp(lt / 0.3);
      ctx.save(); ctx.translate(480, 150); ctx.rotate(-0.06); ctx.scale(ease.outBack(k), ease.outBack(k));
      G.text(ctx, 'IT LIVES!', 0, 30, { size: 96, fam: 'Bungee', color: '#FFD23A', stroke: INK, strokeW: 14, align: 'center', boil: 0 });
      ctx.restore();
      for (let i = 0; i < 40; i++) { const ph = (lt * 0.7 + U.hash(i, 1)) % 1; ctx.fillStyle = ['#E6402E', '#4C72B6', '#F2B84B', '#7BC86A'][i % 4]; ctx.save(); ctx.translate(U.hash(i, 2) * 960, ph * 600 - 40); ctx.rotate(lt * 6 + i); ctx.fillRect(-8, -5, 16, 10); ctx.restore(); }
    } else if (st === 'credits') {
      ctx.fillStyle = '#08080E'; ctx.fillRect(0, 0, 960, 540);
      const names = Wd.TV.credits;
      names.forEach((n, i) => G.text(ctx, n, 480, 560 - lt * 260 + i * 60, { size: i ? 30 : 46, fam: i ? 'Inter' : 'Bungee', weight: 800, color: i ? '#C9CCE0' : '#FFFFFF', align: 'center', boil: 0 }));
    } else if (st === 'season2') {
      const g = ctx.createLinearGradient(0, 0, 0, 540); g.addColorStop(0, '#2A0A18'); g.addColorStop(1, '#6A1530'); ctx.fillStyle = g; ctx.fillRect(0, 0, 960, 540);
      const k = clamp(lt / 0.35);
      ctx.save(); ctx.translate(480, 230); ctx.scale(lerp(1.6, 1, ease.outCubic(k)), lerp(1.6, 1, ease.outCubic(k))); ctx.globalAlpha = k;
      G.text(ctx, Wd.TV.big, 0, 30, { size: 120, fam: 'Bungee', color: '#FFFFFF', align: 'center', boil: 0 });
      ctx.restore();
      if (lt > 0.4) G.text(ctx, Wd.TV.sub, 480, 360, { size: 46, fam: 'Bungee', color: '#FF5A6A', align: 'center', boil: 0, alpha: clamp((lt - 0.4) / 0.3) });
    } else if (st === 'off') {
      ctx.fillStyle = '#050507'; ctx.fillRect(0, 0, 960, 540);
      const k = clamp(lt / 0.18), k2 = clamp((lt - 0.18) / 0.2);
      if (k2 < 1) { ctx.fillStyle = '#FFFFFF'; const hh = lerp(540, 6, ease.inCubic(k)), ww = lerp(960, 8, ease.inCubic(k2)); ctx.fillRect(480 - ww / 2, 270 - hh / 2, ww, hh); }
    }
  };
  // TV set on the wall/stand: screen box (x, y, w) in frame pixels
  Wd.tv = (ctx, x, y, w, t, o = {}) => {
    const h = w * 9 / 16;
    G.rrect(ctx, x - 22, y - 22, w + 44, h + 44, 18, o6('#1B1B22', 960, { lw: 7 }));
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.translate(x, y); ctx.scale(w / 960, h / 540);
    Wd.tvScreen(ctx, o.screenT != null ? o.screenT : t);
    ctx.restore();
    // glass shine
    ctx.save(); ctx.globalAlpha = 0.12; ctx.fillStyle = '#FFF'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w * 0.35, y); ctx.lineTo(x + w * 0.15, y + h); ctx.lineTo(x, y + h); ctx.fill(); ctx.restore();
    G.ellipse(ctx, x + w - 10, y + h + 10, 5, 5, { fill: '#FF3A30', lw: 0, seed: 961 });
    return h;
  };

  // ---------- reverse: the TV wall, over the sofa ----------
  Wd.livingBack = (ctx, t, o = {}) => {
    ctx.fillStyle = '#2E3D5F'; ctx.fillRect(X0, 0, XW, H);
    ctx.fillStyle = '#34456A'; for (let x = from(0, 120); x < X1; x += 120) ctx.fillRect(x, 0, 6, 1300);
    if (BL) Wd.wideBack(ctx, t);
    // plant + lamp
    G.rrect(ctx, 30, 1020, 120, 140, 14, o6('#C8664F', 970)); for (let k = 0; k < 6; k++) G.ellipse(ctx, 90 + Math.cos(k) * 50, 940 - k * 26, 40, 18, o6('#5FAF6A', 971 + k, { lw: 4 }));
    G.rrect(ctx, 960, 560, 12, 600, 4, o6('#1A1A22', 978)); G.poly(ctx, [[910, 560], [1030, 560], [1000, 470], [940, 470]], o6('#F6E7B8', 979, { step: 16 }));
    // console
    G.rrect(ctx, 120, 1050, 840, 120, 16, o6('#9A5F36', 980)); G.rrect(ctx, 150, 1080, 240, 60, 8, o6('#B8794A', 981)); G.rrect(ctx, 690, 1080, 240, 60, 8, o6('#B8794A', 982));
    ctx.fillStyle = '#7E4A2A'; ctx.fillRect(X0, 1170, XW, H - 1170);
    const tw = o.tvW || 860;
    Wd.tv(ctx, (W - tw) / 2, o.tvY || 520, tw, t, o);
  };
  Wd.sofaBack = (ctx, y) => {
    G.rrect(ctx, X0 - 40, y, XW + 80, 700, 70, o6('#3F5B6E', 990));
    G.line(ctx, [[W / 2, y + 30], [W / 2, y + 400]], { lw: 6, seed: 991, color: '#2A3D4A' });
  };

  // ---------- kitchen ----------
  Wd.kitchen = (ctx, t, open, o = {}) => {
    ctx.fillStyle = '#9FC2A8'; ctx.fillRect(X0, 0, XW, H);
    ctx.fillStyle = '#93B89D'; for (let y = 0; y < 1200; y += 80) for (let x = from((y / 80) % 2 ? 0 : 40, 80); x < X1; x += 80) ctx.fillRect(x, y, 36, 36);
    if (BL) { // more cupboards and counter run on to both sides
      for (const [x, w] of [[X0 - 20, BL + 20], [1080, BL + 20]]) { G.rrect(ctx, x, 300, w, 220, 10, o6('#E9E2D4', 1006)); G.rrect(ctx, x, 1000, w, 340, 10, o6('#E9E2D4', 1007)); G.rrect(ctx, x - 10, 980, w + 20, 40, 8, o6('#6A6A7A', 1008)); }
      G.rrect(ctx, X0 + 140, 880, 90, 100, 12, o6('#C8664F', 1009)); G.ellipse(ctx, X1 - 200, 940, 70, 40, o6('#F2B84B', 1038));
    }
    G.rrect(ctx, -20, 300, 260, 220, 10, o6('#F3EDE2', 1000)); G.rrect(ctx, 840, 300, 260, 220, 10, o6('#F3EDE2', 1001));
    G.rrect(ctx, -20, 1000, 300, 340, 10, o6('#F3EDE2', 1002)); G.rrect(ctx, -30, 980, 320, 40, 8, o6('#6A6A7A', 1003));
    G.rrect(ctx, 820, 1000, 300, 340, 10, o6('#F3EDE2', 1004)); G.rrect(ctx, 800, 980, 320, 40, 8, o6('#6A6A7A', 1005));
    ctx.fillStyle = '#D9C9A8'; ctx.fillRect(X0, 1340, XW, H - 1340);
    ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 4; for (let x = from(0, 120); x < X1; x += 120) { ctx.beginPath(); ctx.moveTo(x, 1340); ctx.lineTo(x, H); ctx.stroke(); }
    // fridge (x 290..790, y 420..1420)
    const fx = 290, fy = 420, fw = 500, fh = 1000;
    if (open > 0) {
      G.rrect(ctx, fx, fy, fw, fh, 26, o6('#FFF7D6', 1010));
      for (let k = 1; k < 4; k++) G.rrect(ctx, fx + 20, fy + k * 230, fw - 40, 14, 4, o6('#E2EAF2', 1011 + k, { lw: 4 }));
      if (o.fridge === 'empty') { // sceneState: one lonely bottle on bare shelves
        G.rrect(ctx, fx + 300, fy + 330, 56, 130, 16, o6('#BFE3F2', 1015)); G.rrect(ctx, fx + 314, fy + 300, 28, 40, 6, o6('#4C72B6', 1016));
      } else {
      G.rrect(ctx, fx + 60, fy + 120, 80, 110, 10, o6('#FFFFFF', 1015)); G.rrect(ctx, fx + 170, fy + 150, 130, 80, 30, o6('#F2B84B', 1016)); G.rrect(ctx, fx + 330, fy + 130, 100, 100, 50, o6('#E6402E', 1017));
      G.poly(ctx, [[fx + 80, fy + 460], [fx + 220, fy + 400], [fx + 220, fy + 460]], o6('#FF9FB8', 1018, { step: 12 }));
      G.rrect(ctx, fx + 260, fy + 380, 160, 80, 12, o6('#7BC86A', 1019));
      G.rrect(ctx, fx + 80, fy + 610, 120, 80, 12, o6('#F3EDE2', 1020)); G.ellipse(ctx, fx + 320, fy + 650, 70, 40, o6('#C8664F', 1021));
      }
      // the open door swings toward camera on the left
      const dw = lerp(fw, 140, ease.outBack(clamp(open)));
      G.rrect(ctx, fx - dw * 0.9 + 20, fy - 20, dw, fh + 40, 26, o6('#F4F6FA', 1022));
      // light spill
      ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.5 * clamp(open);
      const g = ctx.createRadialGradient(fx + fw / 2, fy + fh / 2, 50, fx + fw / 2, fy + fh / 2, 800); g.addColorStop(0, '#FFF2B0'); g.addColorStop(1, 'rgba(255,242,176,0)');
      ctx.fillStyle = g; ctx.fillRect(X0, 0, XW, H); ctx.restore();
    } else {
      G.rrect(ctx, fx, fy, fw, fh, 26, o6('#F4F6FA', 1030));
      G.line(ctx, [[fx, fy + 330], [fx + fw, fy + 330]], { lw: 6, seed: 1031 });
      G.rrect(ctx, fx + fw - 60, fy + 120, 22, 160, 10, o6('#B8C2CC', 1032)); G.rrect(ctx, fx + fw - 60, fy + 400, 22, 220, 10, o6('#B8C2CC', 1033));
      // note + magnets
      ctx.save(); ctx.translate(fx + 320, fy + 560 + (o.noteDy || 0)); ctx.rotate(-0.06); // on the right half of the door: the kitchen zoom never cuts its first word
      G.rrect(ctx, -135, -90, 270, 190, 6, o6('#FFF59A', 1034)); G.ellipse(ctx, 0, -86, 16, 16, o6('#E6402E', 1035, { lw: 4 }));
      (o.note || ['NO MORE', 'MIDNIGHT', 'SNACKS!!']).slice(0, 3).forEach((ln, i) => { ctx.save(); ctx.translate(0, -20 + i * 46); const k = Math.min(1, 240 / Math.max(1, G.measure(ctx, ln, 38, 'Permanent Marker', 400))); ctx.scale(k, k); G.text(ctx, ln, 0, 0, { size: 38, fam: 'Permanent Marker', color: '#D02A2A', align: 'center' }); ctx.restore(); });
      ctx.restore();
      G.ellipse(ctx, fx + 110, fy + 160, 26, 26, o6('#4C72B6', 1036, { lw: 4 })); G.rrect(ctx, fx + 200, fy + 130, 60, 60, 8, o6('#7BC86A', 1037, { lw: 4 }));
    }
  };

  // the cold cone of light an open fridge throws across a dark kitchen floor (drawn after the room's light)
  Wd.fridgeCone = (ctx, k = 1) => {
    if (k <= 0) return;
    const fx = 290, fy = 420, fw = 500, fh = 1000;
    ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.4 * k;
    ctx.beginPath(); ctx.moveTo(fx + 30, fy + 40); ctx.lineTo(fx + fw, fy + 40); ctx.lineTo(X1 + 200, H); ctx.lineTo(fx - 160, H); ctx.closePath(); ctx.clip();
    const g = ctx.createLinearGradient(fx + fw / 2, fy, fx + fw / 2 + 200, H); g.addColorStop(0, 'rgba(206,232,255,0.9)'); g.addColorStop(0.55, 'rgba(170,210,255,0.35)'); g.addColorStop(1, 'rgba(150,200,255,0)');
    ctx.fillStyle = g; ctx.fillRect(X0 - 200, fy, XW + 400, H); ctx.restore();
    ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.35 * k; ctx.fillStyle = '#DDF0FF'; ctx.fillRect(fx, fy, fw, fh); ctx.restore(); // the cold box itself glows
  };

  // ---------- bedroom ----------
  Wd.bedroom = (ctx, t, sky) => {
    ctx.fillStyle = '#B8A6D4'; ctx.fillRect(X0, 0, XW, H);
    ctx.fillStyle = '#AE9BCB'; for (let x = from(40, 110); x < X1; x += 110) ctx.fillRect(x, 0, 8, 1260);
    if (BL) Wd.wideBedroom(ctx, t);
    Wd.window(ctx, 640, 300, 330, 380, sky, t, 1050);
    // poster
    ctx.save(); ctx.translate(250, 470); ctx.rotate(-0.04);
    G.rrect(ctx, -150, -190, 300, 380, 6, o6('#1E2550', 1060));
    G.ellipse(ctx, 0, 30, 90, 70, o6('#8B909C', 1061)); for (const sd of [-1, 1]) G.poly(ctx, [[sd * 30, -20], [sd * 70, -80], [sd * 80, -10]], o6('#8B909C', 1062 + sd, { step: 12 }));
    G.ellipse(ctx, 0, 10, 110, 30, { fill: null, lw: 6, stroke: '#F2B84B', seed: 1064, amp: 0.4 });
    G.text(ctx, 'SPACE', 0, -120, { size: 52, fam: 'Bungee', color: '#F2B84B', align: 'center', boil: 0 });
    G.text(ctx, 'CATS', 0, 160, { size: 52, fam: 'Bungee', color: '#F2B84B', align: 'center', boil: 0 });
    ctx.restore();
    ctx.fillStyle = '#7E5A8A'; ctx.fillRect(X0, 1260, XW, H - 1260);
    G.line(ctx, [[X0, 1260], [X1, 1260]], { lw: 6, seed: 1065, amp: 0.3 });
  };
  Wd.bedHead = (ctx) => { G.rrect(ctx, 60, 760, 760, 420, 40, o6('#A86A3E', 1070)); G.rrect(ctx, 100, 800, 680, 120, 30, o6('#BE8152', 1071)); };
  Wd.pillow = (ctx, x = 440, y = 980) => G.rrect(ctx, x - 230, y - 70, 460, 140, 60, o6('#F7F3EC', 1072));
  Wd.duvet = (ctx, y = 1180, flat = false) => {
    G.rrect(ctx, 40, y, 800, 1920 - y + 40, 50, o6('#4C72B6', 1074));
    ctx.save(); ctx.beginPath(); ctx.rect(40, y, 800, 1920 - y); ctx.clip(); ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 10;
    for (let yy = y + 40; yy < 1920; yy += 56) { ctx.beginPath(); for (let x = 40; x <= 840; x += 22) ctx.lineTo(x, yy + ((x / 22) % 2 ? 8 : -8)); ctx.stroke(); }
    ctx.restore();
    G.rrect(ctx, 40, y, 800, 80, 40, o6('#F7F3EC', 1075));
  };
  Wd.nightstand = (ctx, t, txt = '6:00', o = {}) => {
    G.rrect(ctx, 850, 1050, 210, 300, 14, o6('#A86A3E', 1080)); G.rrect(ctx, 870, 1130, 170, 70, 8, o6('#BE8152', 1081));
    G.rrect(ctx, 928, 936 + (o.press ? 12 : 0), 64, 30, 10, o6('#FFC83D', 1083)); // the snooze button on top of the clock (sinks when hit)
    G.rrect(ctx, 880, 960, 160, 90, 14, o6('#22222A', 1082));
    const blink = Math.floor(t * 2) % 2 === 0;
    G.text(ctx, txt, 960, 1024, { size: 50, fam: 'Bungee', color: blink ? '#FF3A30' : '#7A1A18', align: 'center', boil: 0 });
  };

  // ---------- what a landscape camera sees past the portrait stage (drawn only when BL > 0) ----------
  Wd.wideFront = (ctx, t, mode, o) => {
    // left: a bookcase; right: a second window and a plant on a stool
    G.rrect(ctx, X0 + 60, 520, 300, 660, 10, o6('#9A5F36', 870));
    for (let r = 0; r < 4; r++) { G.rrect(ctx, X0 + 80, 560 + r * 150, 260, 16, 4, o6('#7A4A2A', 871 + r, { lw: 4 })); for (let k = 0; k < 6; k++) G.rrect(ctx, X0 + 92 + k * 40, 560 + r * 150 - 96 + (k % 3) * 8, 30, 96 - (k % 3) * 8, 4, o6(['#D9482B', '#4C72B6', '#F2B84B', '#7BC86A', '#E8718D', '#8E6ABF'][(k + r) % 6], 875 + r * 6 + k, { lw: 3.5 })); }
    Wd.window(ctx, W + 110, 330, 300, 400, o.sky || mode, t, 880);
    G.rrect(ctx, W + 190, 1060, 140, 120, 12, o6('#C8664F', 885)); for (let k = 0; k < 6; k++) G.ellipse(ctx, W + 260 + Math.cos(k * 1.3) * 60, 990 - k * 30, 46, 20, o6('#5FAF6A', 886 + k, { lw: 4 }));
  };
  Wd.wideBack = (ctx, t) => {
    G.rrect(ctx, X0 + 80, 700, 260, 470, 10, o6('#3E4E78', 960)); G.rrect(ctx, X0 + 100, 740, 220, 14, 4, o6('#2A3558', 961, { lw: 4 })); G.rrect(ctx, X0 + 100, 940, 220, 14, 4, o6('#2A3558', 962, { lw: 4 }));
    G.rrect(ctx, W + 150, 380, 240, 300, 8, o6('#24304F', 963)); G.ellipse(ctx, W + 270, 530, 70, 70, o6('#F2B84B', 964));
  };
  Wd.wideBedroom = (ctx, t) => {
    G.rrect(ctx, X0 + 90, 640, 320, 620, 12, o6('#9C7AB0', 1090)); G.rrect(ctx, X0 + 110, 660, 135, 580, 8, o6('#AE8CC2', 1091)); G.rrect(ctx, X0 + 255, 660, 135, 580, 8, o6('#AE8CC2', 1092));
    G.ellipse(ctx, X0 + 230, 950, 10, 10, o6('#F2B84B', 1093, { lw: 3 }));
    G.rrect(ctx, W + 140, 380, 260, 200, 8, o6('#F7F3EC', 1094)); G.text(ctx, 'LIFT', W + 270, 500, { size: 64, fam: 'Bungee', color: '#E6402E', align: 'center', boil: 0 });
  };

  // ---------- light: multiply a radial gradient over the frame ----------
  Wd.light = (ctx, mode, o = {}) => {
    const cx = o.x ?? W / 2, cy = o.y ?? H * 0.45, r = o.r ?? 1300;
    const P = {
      evening: ['#FFF4E2', '#E8C9A0', 0.9],
      night: ['#D2D6FF', '#3A3F78', 1],
      late: ['#C0C5F2', '#2A2E5E', 1],
      dawn: ['#FFE6CC', '#9A7FA8', 1],
      fridge: ['#FFF6D8', '#3A3F78', 1],
    }[mode];
    if (!P) return;
    ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = P[2];
    const g = ctx.createRadialGradient(cx, cy, 60, cx, cy, r); g.addColorStop(0, P[0]); g.addColorStop(1, P[1]);
    ctx.fillStyle = g; ctx.fillRect(X0 - 200, -200, XW + 400, H + 400); ctx.restore();
    if (o.tv) { // the TV's flicker on faces
      const [col, b] = o.tv;
      ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = clamp(0.22 * b, 0, 0.5);
      const g2 = ctx.createRadialGradient(cx, cy, 40, cx, cy, 700); g2.addColorStop(0, col); g2.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g2; ctx.fillRect(X0 - 200, -200, XW + 400, H + 400); ctx.restore();
    }
  };

  globalThis.World = Wd;
})();
