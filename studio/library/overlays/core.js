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
    const { U, G, UI, S, FW: W, FH: H, FMT, PI, INK, clamp, lerp, ease, pop, fitText, stamp, norm, PUNCH, HERO_SCENES, palFor } = E;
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
    // ---------- chat thread: { kind: 'chat', name, group, unread, msgs: [{ who: 'me'|'them', name, text, t }],
    // seen, seenT, typing: 'them'|'me', draft, thumb } ----------
    // Built to be read on a phone in a feed: few, big bubbles (the last 3 show), white on dark or on a strong
    // blue, "Seen" in bold. Message times (t) come from the score (a word of the beat), else they are history.
    const CC = { me: '#2F6BF0', them: '#3A3B46', ink: '#FFFFFF', muted: '#A9ADBD', bg: '#101116', bar: '#1C1D25' };
    const wrap = (ctx, str, size, maxW) => {
      const words = String(str).split(/\s+/), lines = []; let cur = '';
      for (const w of words) { const nx = cur ? cur + ' ' + w : w; if (cur && UI.measure(ctx, nx, size, 700) > maxW) { lines.push(cur); cur = w; } else cur = nx; }
      if (cur) lines.push(cur); return lines.slice(0, 3);
    };
    const avatar = (ctx, x, y, r, name, col) => {
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * PI); ctx.fill();
      UI.text(ctx, String(name || '?').trim()[0].toUpperCase(), x, y + r * 0.36, { size: r * 1.05, weight: 800, color: '#FFFFFF', align: 'center' });
    };
    const NAME_COL = ['#E8794A', '#3FB37F', '#B46AE0', '#E0B23A', '#4AA3E8'];
    const nameCol = (n) => NAME_COL[Math.floor(U.hash(String(n).length, String(n).charCodeAt(0) || 1) * NAME_COL.length)];
    const chatScreen = (p) => {
      const fn = (ctx, w, h, t) => {
        ctx.fillStyle = CC.bg; ctx.fillRect(0, 0, w, h);
        // header: back chevron, avatar, name (group: member count), unread badge
        ctx.fillStyle = CC.bar; ctx.fillRect(0, 0, w, 150);
        const title = p.group || p.name || 'Chat';
        avatar(ctx, 72, 104, 28, title, p.group ? '#6A5AE0' : nameCol(title));
        UI.text(ctx, title, 114, 102, { size: 38, weight: 800, color: CC.ink, maxW: w - 200 });
        UI.text(ctx, p.group ? `${p.members || 5} members` : (p.status || 'online'), 114, 134, { size: 24, weight: 700, color: p.group ? CC.muted : '#3FD07F' });
        G.line(ctx, [[30, 92], [18, 104], [30, 116]], { lw: 5, color: '#4D8DFF', seed: 2201, amp: 0 });
        if (p.unread) { const lab = String(p.unread > 99 ? '99+' : p.unread), bw = 30 + lab.length * 16; ctx.fillStyle = '#FF3B30'; ctx.beginPath(); ctx.roundRect(w - 24 - bw, 82, bw, 42, 21); ctx.fill(); UI.text(ctx, lab, w - 24 - bw / 2, 112, { size: 26, weight: 800, color: '#FFFFFF', align: 'center' }); }
        // composer at the bottom: the draft (with a blinking cursor) and the send button
        const cy = h - 92;
        ctx.fillStyle = CC.bar; ctx.fillRect(0, cy - 30, w, 140);
        const draft = p.draft ? String(p.draft) : '';
        const tall = !!(draft && UI.measure(ctx, draft, 30, 700) > w - 170);
        ctx.fillStyle = '#2A2B35'; ctx.beginPath(); ctx.roundRect(20, cy - 12 - (tall ? 36 : 0), w - 112, 64 + (tall ? 36 : 0), 32); ctx.fill();
        // the draft is either typed out over the shot's first second or two (draftType: true) or already there
        const shown = !draft ? '' : !p.draftType ? draft : draft.slice(0, Math.max(1, Math.round(draft.length * clamp((t - p.t0 - 0.2) / Math.max(0.4, draft.length * 0.05)))));
        const dl = shown ? wrap(ctx, shown, 30, w - 170).slice(-2) : [];
        if (dl.length) dl.forEach((l, i) => UI.text(ctx, l, 40, cy + 30 - (dl.length - 1 - i) * 36, { size: 30, weight: 700, color: CC.ink }));
        else UI.text(ctx, 'Message…', 40, cy + 30, { size: 30, weight: 700, color: '#6E7284' });
        if (draft && Math.floor(t * 2.4) % 2 === 0) { const cx = 40 + UI.measure(ctx, dl[dl.length - 1] || '', 30, 700) + 4; ctx.fillStyle = '#4D8DFF'; ctx.fillRect(cx, cy + 4, 3, 34); }
        ctx.fillStyle = draft ? '#2F6BF0' : '#3A3B46'; ctx.beginPath(); ctx.arc(w - 50, cy + 20, 32, 0, 2 * PI); ctx.fill();
        G.poly(ctx, [[w - 64, cy + 4], [w - 34, cy + 20], [w - 64, cy + 36], [w - 58, cy + 20]], { fill: '#FFFFFF', lw: 0, seed: 2202, amp: 0 });
        // the thread, bottom up: the newest bubble sits just above the composer
        const vis = (p.msgs || []).filter((m) => m.t == null || t >= m.t);
        let y = cy - 52 - (draft && UI.measure(ctx, draft, 30, 700) > w - 170 ? 40 : 0);
        // "typing…" runs until that side's last timed message lands (or for the whole shot when none is timed)
        const fut = (p.msgs || []).filter((m) => m.t != null && m.who === p.typing);
        const typing = p.typing && (p.typingT == null || t >= p.typingT) && (!fut.length || t < Math.max(...fut.map((m) => m.t)));
        if (typing) { // "… is typing": three dots in a bubble
          const me = p.typing === 'me', bx = me ? w - 20 - 110 : 20;
          ctx.fillStyle = me ? CC.me : CC.them; ctx.beginPath(); ctx.roundRect(bx, y - 66, 110, 66, 33); ctx.fill();
          for (let k = 0; k < 3; k++) { ctx.fillStyle = '#E8EAF2'; ctx.beginPath(); ctx.arc(bx + 30 + k * 25, y - 33 - Math.abs(Math.sin(t * 8 + k * 0.9)) * 8, 7.5, 0, 2 * PI); ctx.fill(); }
          y -= 66 + 22;
        }
        const lastMe = [...vis].reverse().find((m) => m.who === 'me') || vis[vis.length - 1]; // the receipt sits under my last bubble, else under theirs ("seen" by me)
        const seenOn = p.seen && lastMe && (p.seenT == null || t >= p.seenT);
        const SZ = 50, LH = 60, PADX = 26, maxB = w - 70;
        const bubbles = vis.slice(-3).reverse();
        for (const m of bubbles) {
          const me = m.who === 'me', lines = wrap(ctx, m.text, SZ, maxB - 2 * PADX);
          const bw = Math.min(maxB, Math.max(...lines.map((l) => UI.measure(ctx, l, SZ, 700))) + 2 * PADX), bh = lines.length * LH + 36;
          if (m === lastMe && seenOn) { // the read receipt under my last bubble, popping in
            const k = p.seenT != null ? ease.outBack(clamp((t - p.seenT) / 0.25)) : 1;
            ctx.save(); ctx.translate(me ? w - 24 : (p.group ? 70 : 26), y - 4); ctx.scale(k, k);
            UI.text(ctx, typeof p.seen === 'string' ? p.seen : 'Seen', 0, 0, { size: 34, weight: 800, color: '#C9CDDB', align: me ? 'right' : 'left' });
            ctx.restore(); y -= 50;
          }
          const k = m.t != null ? ease.outBack(clamp((t - m.t) / 0.25)) : 1;
          const bx = me ? w - 20 - bw : (p.group ? 64 : 20), by = y - bh;
          ctx.save(); ctx.translate(me ? bx + bw : bx, by + bh); ctx.scale(k, k); ctx.translate(-(me ? bx + bw : bx), -(by + bh));
          ctx.fillStyle = me ? CC.me : CC.them; ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 26); ctx.fill();
          lines.forEach((l, i) => UI.text(ctx, l, bx + PADX, by + 60 + i * LH, { size: SZ, weight: 700, color: CC.ink }));
          ctx.restore();
          if (!me && p.group && m.name) { avatar(ctx, 34, by + bh - 22, 20, m.name, nameCol(m.name)); UI.text(ctx, m.name, bx + 6, by - 10, { size: 20, weight: 800, color: nameCol(m.name) }); y -= 26; }
          y = by - 16;
          if (y < 190) break;
        }
        if (p.unread && p.group) { // the "N unread messages" divider above the thread
          const lab = `${p.unread} unread messages`; ctx.fillStyle = 'rgba(255,59,48,0.18)'; ctx.fillRect(0, Math.max(160, y - 56), w, 44);
          UI.text(ctx, lab, w / 2, Math.max(160, y - 56) + 31, { size: 22, weight: 800, color: '#FF6B61', align: 'center' });
        }
      };
      fn.dark = true;
      return fn;
    };

    // ---------- a story / post: { kind: 'story', name, scene: beach|gym|food|party|sunset, caption, ago } ----------
    const SKY = { beach: ['#7EC8F5', '#C7ECFF'], gym: ['#3A3F52', '#575D74'], food: ['#F3D9B4', '#F7E7CC'], party: ['#2A1748', '#5A2A82'], sunset: ['#FF8A5B', '#FFD07A'] };
    const storyScene = (ctx, w, h, sc, t) => {
      const [a, b] = SKY[sc] || SKY.beach, g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, a); g.addColorStop(1, b);
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      const o = (fill, seed) => ({ fill, lw: 4, seed, stroke: INK, amp: 0.6 });
      if (sc === 'beach' || sc === 'sunset') {
        G.ellipse(ctx, 300, sc === 'sunset' ? 470 : 230, 62, 62, o(sc === 'sunset' ? '#FFE07A' : '#FFD84A', 2301));
        ctx.fillStyle = sc === 'sunset' ? '#E2664A' : '#2F8FD8'; ctx.fillRect(0, 470, w, 170);
        for (let i = 0; i < 4; i++) G.line(ctx, [[30 + i * 95, 520 + (i % 2) * 40], [80 + i * 95, 520 + (i % 2) * 40]], { lw: 4, color: 'rgba(255,255,255,0.7)', seed: 2302 + i, amp: 0.3 });
        G.rrect(ctx, -10, 630, w + 20, h, 0, o('#F1D48B', 2310));
        if (sc === 'beach') { G.line(ctx, [[110, 820], [150, 560]], { lw: 8, color: INK, seed: 2311 }); G.poly(ctx, [[40, 600], [150, 520], [260, 600]], o('#FF5A6A', 2312)); G.rrect(ctx, 220, 760, 140, 60, 18, o('#4AC3B1', 2313)); }
        else for (let i = 0; i < 3; i++) G.poly(ctx, [[i * 150 - 40, 470], [i * 150 + 60, 360 + (i % 2) * 40], [i * 150 + 160, 470]], o('#8A3E5A', 2320 + i));
      } else if (sc === 'gym') {
        ctx.fillStyle = '#2B2F3D'; ctx.fillRect(0, 560, w, h);
        G.rrect(ctx, 60, 300, 290, 230, 10, o('#9AA3BE', 2330)); // mirror
        for (let i = 0; i < 3; i++) { const y = 610 + i * 70; G.line(ctx, [[70, y], [340, y]], { lw: 10, color: '#C9CED8', seed: 2331 + i }); for (const x of [80, 330]) G.rrect(ctx, x - 14, y - 26, 28, 52, 6, o('#33363F', 2335 + i)); }
        G.rrect(ctx, 150, 330, 120, 160, 50, o('#E9A92B', 2340)); G.ellipse(ctx, 210, 300, 46, 46, o('#F2C4A0', 2341)); // someone at the mirror
        G.limb(ctx, [[150, 370], [100, 330], [120, 280]], { color: '#F2C4A0', lw: 26, outline: 4, seed: 2342 });
      } else if (sc === 'food') {
        G.ellipse(ctx, w / 2, 520, 180, 60, o('#FFFFFF', 2350));
        G.ellipse(ctx, w / 2, 470, 120, 56, o('#D9913A', 2351)); G.rrect(ctx, w / 2 - 128, 480, 256, 22, 10, o('#6B3A1E', 2352)); G.rrect(ctx, w / 2 - 132, 500, 264, 18, 8, o('#5FBF4A', 2353)); G.ellipse(ctx, w / 2, 540, 124, 30, o('#E4A74A', 2354));
        for (let i = 0; i < 5; i++) G.ellipse(ctx, w / 2 - 60 + i * 30, 448 - (i % 2) * 8, 4, 6, { fill: '#FFF4DE', lw: 0, seed: 2355 + i });
      } else { // party
        for (let i = 0; i < 40; i++) { ctx.fillStyle = NAME_COL[i % NAME_COL.length]; ctx.save(); ctx.translate(U.hash(i, 3) * w, (U.hash(i, 5) * h + t * 90) % h); ctx.rotate(U.hash(i, 7) * 6 + t * 3); ctx.fillRect(-7, -3, 14, 6); ctx.restore(); }
        G.ellipse(ctx, w / 2, 230, 70, 70, o('#C9CED8', 2360)); for (let i = 0; i < 5; i++) G.line(ctx, [[w / 2 - 60 + i * 30, 170], [w / 2 - 60 + i * 30, 290]], { lw: 2, color: 'rgba(0,0,0,0.3)', seed: 2361 + i, amp: 0 });
      }
    };
    const storyScreen = (p) => {
      const fn = (ctx, w, h, t) => {
        storyScene(ctx, w, h, p.scene || 'beach', t);
        // progress bars and the poster's name
        const u = clamp((t - p.t0) / Math.max(0.5, p.t1 - p.t0));
        for (let i = 0; i < 3; i++) { const x = 16 + i * ((w - 32) / 3); ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.fillRect(x, 62, (w - 32) / 3 - 6, 5); ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x, 62, ((w - 32) / 3 - 6) * (i < 1 ? 1 : i === 1 ? u : 0), 5); }
        ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, 70, w, 76);
        avatar(ctx, 46, 108, 24, p.name || '?', nameCol(p.name || '?'));
        UI.text(ctx, p.name || 'friend', 82, 118, { size: 28, weight: 800, color: '#FFFFFF', maxW: 200 });
        UI.text(ctx, p.ago || '2h', 82 + Math.min(200, UI.measure(ctx, p.name || 'friend', 28, 800)) + 14, 118, { size: 24, weight: 700, color: 'rgba(255,255,255,0.85)' });
        if (p.caption) { // a sticker caption: white box, black bold text, tilted
          const lines = wrap(ctx, p.caption, 40, w - 120), bw = Math.max(...lines.map((l) => UI.measure(ctx, l, 40, 700))) + 44, bh = lines.length * 50 + 26;
          ctx.save(); ctx.translate(w / 2, h * 0.68); ctx.rotate(-0.05);
          ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 14); ctx.fill();
          lines.forEach((l, i) => UI.text(ctx, l, 0, -bh / 2 + 52 + i * 50, { size: 40, weight: 800, color: '#111111', align: 'center' }));
          ctx.restore();
        }
        // reply bar
        ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(20, h - 96, w - 110, 58, 29); ctx.stroke();
        UI.text(ctx, `Reply to ${p.name || 'friend'}…`, 44, h - 58, { size: 22, weight: 700, color: 'rgba(255,255,255,0.9)', maxW: w - 160 });
        G.text(ctx, '♥', w - 54, h - 50, { size: 44, fam: 'Inter', weight: 800, color: '#FFFFFF', align: 'center', boil: 0 });
      };
      fn.dark = true;
      return fn;
    };
    const screenFor = (p) => (p.kind === 'chat' ? chatScreen(p) : p.kind === 'story' ? storyScreen(p) : phoneScreen(p));
    const PHONES = S.PHONES.map((p) => Object.assign({ screen: screenFor(p) }, p));
    const PH = FMT.phone;
    // a thumb hovering over the send button (chat, thumb: true): hesitates, dips toward it, pulls back
    function thumb(ctx, cx, cy, h, rot, p, t) {
      const w = h * 0.47, b = h * 0.016, sw = w - 2 * b, sh = h - 2 * b, k = sw / UI.PHONE_W, ph = sh / k;
      const bx = -sw / 2 + (UI.PHONE_W - 50) * k, by = -sh / 2 + (ph - 72) * k; // the send button, phone-local
      const dip = Math.max(0, Math.sin((t - p.t0) * 3.2 - 0.6)); // hovers, dips toward it, pulls back: never presses
      const dx = 0.5, dy = 0.866, gap = (14 + 34 * (1 - dip)) * k; // it comes from the lower right
      const L = h * 0.42, R = h * 0.05;
      const skin = palFor(E.HERO).skin || '#F2C4A0', skinD = palFor(E.HERO).skinD || '#DDA07C';
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.translate(bx + dx * gap, by + dy * gap); ctx.rotate(-Math.atan2(dx, dy));
      ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.beginPath(); ctx.roundRect(-R + 10, 14, R * 2, L, R); ctx.fill();
      G.rrect(ctx, -R, 0, R * 2, L, R, { fill: skin, lw: Math.max(4, h * 0.0075), seed: 2370, stroke: INK, amp: 0.4 });
      G.rrect(ctx, -R * 0.6, R * 0.22, R * 1.2, R * 1.15, R * 0.55, { fill: '#F8DDCB', lw: 3, seed: 2371, stroke: skinD, amp: 0.3 }); // the nail
      G.line(ctx, [[-R * 0.55, R * 2.3], [R * 0.4, R * 2.45]], { lw: 3, color: skinD, seed: 2372, amp: 0.3 }); // knuckle crease
      ctx.restore();
    }
    function phone(ctx, t) {
      const p = PHONES.find((q) => t >= q.t0 && t < q.t1); if (!p) return;
      const k = ease.outBack(clamp((t - p.t0) / 0.3));
      // with the hero on screen the phone is held to the side, smaller, so his acting stays visible; a chat or a
      // story needs to be read, so it gets a bigger layout of its own (still clear of the captions and the
      // platform's right-hand icons)
      const sh = S.SHOTS.find((q) => t >= q.at && t < q.end), side = sh && HERO_SCENES.has(sh.scene);
      const big = p.kind === 'chat' || p.kind === 'story';
      const L = side ? (big && PH.read ? PH.read : PH.side) : PH.center;
      UI.phone(ctx, W / 2 + L.x, lerp(PH.from, L.y, k), L.h, p.screen, t, { rot: (1 - k) * 0.15 + L.rot, time: p.clock || '9:41', dark: true });
      if (p.kind === 'chat' && p.thumb && k > 0.95) thumb(ctx, W / 2 + L.x, L.y, L.h, L.rot, p, t);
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
