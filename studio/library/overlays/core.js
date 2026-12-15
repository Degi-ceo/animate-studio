// Overlays: drawn over the film in frame space (never zoomed by the camera), in the order defined here.
// Positions come from the format profile (studio/library/formats.js), so 9:16 and 16:9 both lay out.
(function () {
  Lib.group('overlay', {
    flash: { describe: 'white flash frames on hits (score FLASH)' },
    hud: { describe: 'status pills at the top (score HUD: EPISODES 4/8, ALARM IN 2H)' },
    titles: { describe: 'yellow chapter titles and red timestamps (score TITLES, TIMES)' },
    phone: { describe: 'phone screens sliding in (score PHONES)' },
    stamps: { describe: 'sound-word stamps (POW, CRUNCH) from the shots' },
    captions: { describe: 'word-by-word captions from the voice timing, punch words in red' },
  }, (E) => {
    const { U, G, UI, S, FW: W, FH: H, FMT, PI, INK, clamp, lerp, ease, pop, fitText, stamp, norm, PUNCH, HERO_SCENES } = E;
    const WORDS = S.WORDS;
    function flash(ctx, t) {
      let fl = 0; for (const f of S.FLASH) if (t >= f && t < f + 0.12) fl = Math.max(fl, 0.5 * (1 - (t - f) / 0.12));
      if (fl > 0) { ctx.fillStyle = `rgba(255,255,255,${fl})`; ctx.fillRect(0, 0, W, H); }
    }
    function hud(ctx, t) {
      const h = S.HUD.filter((x) => t >= x.t).pop(); if (!h) return;
      const hk = clamp((t - h.t) / 0.25), sc = h.t > 0 ? 1 + 0.25 * Math.sin(hk * PI) : 1;
      let x = G.SAFE.x + 20; const y = FMT.hud ? FMT.hud.y : G.SAFE.y + 18;
      for (const it of h.items) {
        const w1 = G.measure(ctx, it.label, 30, 'Inter', 800), w2 = G.measure(ctx, it.value, 34, 'Inter', 800), w = 26 + 22 + w1 + 14 + w2 + 26;
        ctx.save(); ctx.translate(x + w / 2, y + 32); ctx.scale(sc, sc); ctx.translate(-w / 2, -32);
        ctx.fillStyle = 'rgba(18,16,28,0.82)'; ctx.beginPath(); ctx.roundRect(0, 0, w, 64, 32); ctx.fill();
        ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.stroke();
        ctx.fillStyle = it.dot || '#2FBF71'; ctx.beginPath(); ctx.arc(34, 32, 10, 0, 2 * PI); ctx.fill();
        G.text(ctx, it.label, 56, 43, { size: 30, fam: 'Inter', weight: 800, color: '#B9BCD0', boil: 0 });
        G.text(ctx, it.value, 56 + w1 + 14, 44, { size: 34, fam: 'Inter', weight: 800, color: it.bad ? '#FF5A4A' : '#FFFFFF', boil: 0 });
        ctx.restore();
        x += w + 16;
      }
    }
    const TI = FMT.title;
    function titles(ctx, t) {
      const ti = S.TITLES.find((x) => t >= x[0] && t < x[1]);
      if (ti) { const k = pop(t, ti[0], 0.22); ctx.save(); ctx.translate(W / 2 + TI.x, TI.y); ctx.rotate(-0.05 + 0.03 * k); ctx.scale(k, k); fitText(ctx, ti[2], 0, 0, 96, G.SAFE.w - 60, { fam: 'Bungee', color: '#FFD23F', stroke: INK, strokeW: 20, boil: 0.3 }); ctx.restore(); }
      const tm = S.TIMES.find((x) => t >= x[0] && t < x[1]);
      if (tm) { const k = pop(t, tm[0], 0.2) * (1 + 0.04 * Math.sin(t * 8)); ctx.save(); ctx.translate(W / 2 + TI.x, TI.timeY); ctx.rotate(0.04); ctx.scale(k, k); fitText(ctx, tm[2], 0, 0, 104, G.SAFE.w - 60, { fam: 'Bungee', color: '#FF3B30', stroke: '#FFFFFF', strokeW: 18, boil: 0.3 }); fitText(ctx, tm[2], 0, 0, 104, G.SAFE.w - 60, { fam: 'Bungee', color: '#FF3B30', stroke: INK, strokeW: 8, boil: 0.3 }); ctx.restore(); }
    }
    // generic phone screen: { app, big, title, sub, button, color }
    const phoneScreen = (p) => (ctx, w, h) => {
      ctx.fillStyle = '#121214'; ctx.fillRect(0, 0, w, h);
      if (p.app) UI.text(ctx, String(p.app).toUpperCase(), w / 2, 110, { size: 26, weight: 800, color: '#8E93A8', align: 'center' });
      if (p.color) { const g = ctx.createLinearGradient(0, 130, 0, 470); g.addColorStop(0, p.color); g.addColorStop(1, G.tint(p.color, 0.3)); ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(24, 140, w - 48, 330, 18); ctx.fill(); }
      if (p.big) UI.text(ctx, p.big, w / 2, 290, { size: p.big.length > 6 ? 64 : 110, weight: 800, color: '#FFFFFF', align: 'center' });
      if (p.title) UI.text(ctx, p.title, w / 2, p.big ? 380 : 300, { size: 34, weight: 800, color: p.color ? '#FFF3C4' : '#FFFFFF', align: 'center' });
      if (p.sub) UI.text(ctx, p.sub, w / 2, 430, { size: 22, weight: 800, color: p.color ? '#FFF3C4' : '#FF5A4A', align: 'center' });
      if (p.button) { ctx.fillStyle = p.color ? '#FFFFFF' : '#2FBF71'; ctx.beginPath(); ctx.roundRect(24, 500, w - 48, 70, 35); ctx.fill(); UI.text(ctx, p.button, w / 2, 546, { size: 28, weight: 800, color: p.color ? '#111' : '#FFFFFF', align: 'center' }); }
    };
    const PHONES = S.PHONES.map((p) => Object.assign({ screen: phoneScreen(p) }, p));
    const PH = FMT.phone;
    function phone(ctx, t) {
      const p = PHONES.find((q) => t >= q.t0 && t < q.t1); if (!p) return;
      const k = ease.outBack(clamp((t - p.t0) / 0.3));
      // with the hero on screen the phone is held to the side, smaller, so his acting stays visible
      const sh = S.SHOTS.find((q) => t >= q.at && t < q.end), L = sh && HERO_SCENES.has(sh.scene) ? PH.side : PH.center;
      UI.phone(ctx, W / 2 + L.x, lerp(PH.from, L.y, k), L.h, p.screen, t, { rot: (1 - k) * 0.15 + L.rot, time: p.clock || '9:41', dark: true });
    }
    // sound-word stamps live in screen space (not zoomed by the camera), so they always fit the frame;
    // their x/y are written for a 1080 x 1920 frame and scaled to this one
    // effects over the head (! ? #!?@! vein) sit up and to the right of the face: a stamp in the same shot moves left
    const TOP_FX = new Set(['exclaim', 'question', 'symbols', 'vein']);
    const STAMPS = S.SHOTS.flatMap((sh) => (sh.stamps || []).map((st) => {
      const o = Object.assign({ until: sh.end }, st);
      if ((sh.fx || []).some((f) => TOP_FX.has(f))) {
        if (sh.scene === 'bed') { o.x = 800; o.y = (st.y ?? 700) + 120; } // the face sits left in bed shots: the wall on the right is free
        else { o.x = st.x == null ? 270 : st.x > 540 ? Math.min(1080 - st.x, 330) : Math.min(st.x, 330); o.y = (st.y ?? 700) + 160; }
      }
      return o;
    })).filter((st) => st.text);
    const sx = W / 1080, sy = H / 1920, ss = FMT.stampScale;
    const SY = FMT.stampY || [0, 1920];
    function stamps(ctx, t) { for (const st of STAMPS) stamp(ctx, st.text, clamp(st.x ?? 540, 320, 760) * sx, clamp(st.y ?? 700, SY[0], SY[1]) * sy, t, st.t, { size: (st.size || 120) * ss, color: st.color, dur: st.dur, until: st.until }); }
    // word-by-word captions in chunks of up to 3 words, broken at punctuation and pauses
    const CH = []; { let cur = null; WORDS.forEach((w, i) => { const prev = WORDS[i - 1]; const brk = !cur || cur.w.length >= 3 || /[.,?!…]["”]?$/.test(prev[0]) || w[1] - prev[2] > 0.3; if (brk) { cur = { w: [], a: w[1] }; CH.push(cur); } cur.w.push(w); });
      // no one-letter orphans ("I", "a") alone on screen: they flash like a stray bar. Join them to a neighbour.
      for (let i = 0; i < CH.length; i++) {
        const c = CH[i]; if (c.w.length !== 1 || c.w[0][0].replace(/[^A-Za-z0-9]/g, '').length > 1) continue;
        const prev = CH[i - 1], next = CH[i + 1];
        if (next && (!prev || /[.,?!…]["”]?$/.test(prev.w[prev.w.length - 1][0]) || prev.w.length >= 3)) { next.w.unshift(c.w[0]); next.a = c.a; CH.splice(i--, 1); }
        else if (prev) { prev.w.push(c.w[0]); CH.splice(i--, 1); }
      }
      CH.forEach((c, i) => { c.b = CH[i + 1] ? Math.min(CH[i + 1].a, c.w[c.w.length - 1][2] + 0.6) : c.w[c.w.length - 1][2] + 0.5; });
      // a line said before a cut ends at the cut: no old words hanging over the first frames of the next shot
      const CUTS = S.SHOTS.map((q) => q.at).filter((x) => x > 0).sort((p, q) => p - q);
      CH.forEach((c) => { const said = c.w[c.w.length - 1][2], cut = CUTS.find((x) => x > said - 0.05 && x > c.a); if (cut != null) c.b = Math.min(c.b, cut); }); }
    const CAP_Y = FMT.caption.y, CAP = FMT.caption.size;
    function captions(ctx, t) {
      const c = CH.find((q) => t >= q.a && t < q.b); if (!c) return;
      const words = c.w.map((w) => ({ txt: w[0].replace(/["“”]/g, '').toUpperCase(), raw: norm(w[0]), t: w[1] }));
      // a one-letter word ("I", "a") opening a chunk appears with the next word, never alone on screen
      if (words.length > 1 && words[0].txt.replace(/[^A-Z0-9]/g, '').length <= 1) words[0].t = words[1].t;
      // the gap holds the outline of both words (strokeW 18) and the pop of the active word (up to +22 %),
      // so the active word never runs into its neighbours
      const SW = 18, POP = 0.22, sp = CAP * 0.3 + SW;
      const ws = words.map((w) => G.measure(ctx, w.txt, CAP, 'Inter', 800));
      const total = ws.reduce((a, b) => a + b, 0) + sp * (words.length - 1) + POP * Math.max(...ws);
      const maxW = G.SAFE.w - 40, k = Math.min(1, maxW / total);
      let x = G.SAFE.x + G.SAFE.w / 2 - (total * k) / 2 + (POP * Math.max(...ws) * k) / 2;
      ctx.save(); ctx.translate(0, CAP_Y);
      words.forEach((w, i) => {
        const on = t >= w.t, cur = on && (i === words.length - 1 || t < words[i + 1].t);
        const grow = cur ? POP * Math.max(0, 1 - (t - w.t) / 0.1) : 0; // the active word pushes its neighbours aside
        if (i > 0 && grow) x += (ws[i] * grow * k) / 2;
        if (on) {
          const sc = 1 + grow;
          const col = PUNCH.has(w.raw) ? '#FF3B30' : cur ? '#FFD23F' : '#FFFFFF';
          ctx.save(); ctx.translate(x + (ws[i] * k) / 2, 0); ctx.scale(k * sc, k * sc); ctx.rotate(cur ? -0.03 : 0);
          G.text(ctx, w.txt, 0, 0, { size: CAP, fam: 'Inter', weight: 800, color: col, stroke: INK, strokeW: 18, align: 'center', boil: 0 });
          ctx.restore();
        }
        x += (ws[i] * (1 + (i < words.length - 1 ? grow / 2 : 0)) + sp) * k;
      });
      ctx.restore();
    }
    return { flash, hud, titles, phone, stamps, captions };
  });
})();
