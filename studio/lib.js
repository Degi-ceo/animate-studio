// THE SHOT LIBRARY: turns the pipeline's resolved timeline (globalThis.SCORE, written by `stages/score.js`)
// into a film. Every shot names a scene, a mood, an action, a camera and effects from the catalogue in
// pipeline/catalog.js; this file is the only place that knows how to draw them. Pure function of t.
(function () {
  const U = globalThis.U, G = globalThis.G, S = globalThis.SCORE, T = globalThis.Toon, Wd = globalThis.World, Shots = globalThis.Shots, UI = globalThis.UI, Studio = globalThis.Studio;
  const { clamp, lerp, ease } = U;
  const W = G.W, H = G.H, PI = Math.PI, INK = T.INK;
  const EP = S.EPISODE;

  G.setStyle('paper', { hatch: false, second: false, amp: 0.32, boilFps: 8, post: { paper: 0.1, grain: 0.03, vignette: 0.22 } });
  // weighted ink: closed outlines get a second, offset pass on the shadow side (a brush, not a pen)
  if (!G.__weighted) {
    G.__weighted = true;
    const base = G.shape;
    G.shape = (ctx, pts, o = {}) => {
      const p = base(ctx, pts, o);
      const lw = (o.lw ?? 4) * G.style.lw;
      if (o.weight !== false && o.closed !== false && lw >= 3 && (o.stroke || G.C.ink) && p && p.length > 2) {
        ctx.save(); ctx.beginPath(); G.path(ctx, p.map(([x, y]) => [x + lw * 0.28, y + lw * 0.36]), true);
        ctx.lineWidth = lw * 0.85; ctx.strokeStyle = o.stroke || G.C.ink; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        if (o.alpha != null && o.alpha !== 1) ctx.globalAlpha *= o.alpha;
        ctx.stroke(); ctx.restore();
      }
      return p;
    };
  }

  // ---------- cast colours ----------
  const BASE_PAL = Object.assign({}, T.PAL);
  const palFor = (c) => {
    if (!c) return BASE_PAL;
    const p = Object.assign({}, BASE_PAL);
    if (c.hoodie) Object.assign(p, { hoodie: c.hoodie, hoodieD: G.tint(c.hoodie, -0.15), hoodieL: G.tint(c.hoodie, 0.2) });
    if (c.hair) Object.assign(p, { hair: c.hair, hairL: G.tint(c.hair, 0.2) });
    if (c.skin) Object.assign(p, { skin: c.skin, skinD: G.tint(c.skin, -0.12) });
    if (c.pants) Object.assign(p, { jog: c.pants, jogD: G.tint(c.pants, -0.15) });
    return p;
  };
  const withPal = (c, fn) => { const keep = Object.assign({}, T.PAL); Object.assign(T.PAL, palFor(c)); try { return fn(); } finally { Object.assign(T.PAL, keep); } };
  const HERO = (EP.cast && EP.cast.hero) || null;

  // ---------- timing helpers ----------
  const kf = (t, ks) => U.keys(t, ks.map(([a, v, e]) => [a, v, e || ease.inOutCubic]));
  const pop = (t, t0, d = 0.25) => ease.outBack(clamp((t - t0) / d));
  const spring = (t, t0, f = 3, d = 7) => (t < t0 ? 0 : Math.exp(-(t - t0) * d) * Math.cos((t - t0) * f * 2 * PI));
  const WORDS = S.WORDS;
  // lip shapes from the word's own letters, spread over its duration: [open, width]
  const VIS = { a: [1, 1.05], e: [0.55, 1.25], i: [0.45, 1.3], y: [0.45, 1.25], o: [0.75, 0.6], u: [0.55, 0.55], mbp: [0, 0.9], fv: [0.14, 1.05], w: [0.3, 0.5], c: [0.28, 1] };
  const visKeys = (w) => {
    const runs = String(w).toLowerCase().replace(/[^a-z]/g, '').match(/[aeiouy]+|[^aeiouy]+/g) || ['a'];
    return runs.map((r) => (/[aeiouy]/.test(r[0]) ? VIS[r[0]] : /[mbp]/.test(r) ? VIS.mbp : /[fv]/.test(r) ? VIS.fv : r[0] === 'w' ? VIS.w : VIS.c));
  };
  const VK = WORDS.map(([w, a, b]) => { let k = visKeys(w); const max = Math.max(1, Math.floor((b - a) / 0.075)); if (k.length > max) k = Array.from({ length: max }, (_, i) => k[Math.floor((i + 0.5) * k.length / max)]); return k; });
  const vis = (t) => {
    for (let i = 0; i < WORDS.length; i++) {
      const [, a, b] = WORDS[i]; if (t < a - 0.05) break; if (t > b + 0.06) continue;
      const k = VK[i], n = k.length, x = clamp((t - a) / Math.max(0.06, b - a)) * n - 0.5;
      const j = clamp(Math.floor(x), 0, n - 1), j2 = Math.min(n - 1, j + 1), f = x < 0 ? 0 : sstep(x - j);
      const edge = sstep(Math.min((t - a + 0.05) / 0.08, (b + 0.06 - t) / 0.1));
      return [lerp(k[j][0], k[j2][0], f) * edge, lerp(k[j][1], k[j2][1], f)];
    }
    return [0, 1];
  };
  const talk = (t) => vis(t)[0];
  const blink = (t, seed = 1) => { const p = 3.1 + U.hash(seed) * 1.2; const ph = ((t + U.hash(seed, 2) * p) % p); return ph < 0.13 ? Math.sin((ph / 0.13) * PI) : 0; };
  const norm = (w) => String(w).toLowerCase().replace(/[^a-z0-9ąćęłńóśźż']/g, '');
  const PUNCH = new Set((S.PUNCH || []).map(norm));
  const sstep = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
  // punch-word accent: ramps in over 3 frames, then decays (no one-frame pop)
  const accent = (t) => { let a = 0; for (const [w, s0] of WORDS) { if (s0 - 0.18 > t) break; if (!PUNCH.has(norm(w))) continue; const k = t - s0 + 0.18; if (k < 0.18) a = Math.max(a, sstep(k / 0.18)); else if (k < 0.8) a = Math.max(a, Math.exp(-(k - 0.18) * 5)); } return a; };
  // speaking envelope for the body: smooth in before a word, holds through short gaps, eases out after,
  // so gestures follow phrases instead of flickering with every syllable (that is the mouth's job)
  const talkEnv = (t) => { let e = 0; for (const [, a, b] of WORDS) { if (a - 0.15 > t) break; if (t > b + 0.35) continue; e = Math.max(e, t < a ? sstep((t - a + 0.15) / 0.15) : t <= b ? 1 : 1 - sstep((t - b) / 0.35)); } return e; };

  // ---------- props ----------
  const remote = (ctx, Hd, ang) => { ctx.save(); ctx.translate(Hd[0], Hd[1]); ctx.rotate((ang || 0) + PI / 2); G.rrect(ctx, -18, -70, 36, 110, 12, { fill: '#2C2C36', lw: 6, seed: 1200, stroke: INK }); G.ellipse(ctx, 0, -52, 8, 8, { fill: '#FF3A30', lw: 0, seed: 1201 }); ctx.restore(); };
  const phoneProp = (glow) => (ctx, Hd) => { ctx.save(); ctx.translate(Hd[0], Hd[1] - 40); G.rrect(ctx, -42, -78, 84, 150, 14, { fill: '#1B1A1F', lw: 6, seed: 1210, stroke: INK }); G.rrect(ctx, -34, -68, 68, 128, 8, { fill: glow || '#9FD4FF', lw: 0, seed: 1211 }); ctx.restore(); };
  const chip = (ctx, Hd) => G.ellipse(ctx, Hd[0] + 4, Hd[1] - 30, 20, 15, { fill: '#F2C14E', lw: 5, seed: 1220, stroke: INK });
  const mug = (ctx, Hd) => { ctx.save(); ctx.translate(Hd[0], Hd[1] - 30); G.rrect(ctx, -34, -44, 68, 80, 12, { fill: '#F3EDE2', lw: 6, seed: 1230, stroke: INK }); G.ellipse(ctx, 40, -4, 16, 22, { fill: null, lw: 7, seed: 1231, stroke: INK }); ctx.restore(); };
  const bag = (ctx, Hd) => G.poly(ctx, [[Hd[0] - 50, Hd[1] + 40], [Hd[0] - 40, Hd[1] - 80], [Hd[0] + 40, Hd[1] - 84], [Hd[0] + 50, Hd[1] + 40]], { fill: '#E6402E', lw: 6, seed: 1360, stroke: INK, step: 14 });
  const PROPS = { remote, phone: phoneProp(), mug, snack: bag };

  // ================= ACTING =================
  // moods: the face. (mouth is replaced by lip-sync while the narrator speaks, unless lipsync:false)
  const MOODS = {
    neutral: { eyes: 'open', brows: 'neutral', mouth: 'smile' },
    happy: { eyes: 'happy', brows: 'up', mouth: 'grin' },
    smug: { eyes: 'open', brows: 'smug', squint: 0.5, mouth: 'smirk', tilt: -0.08 },
    excited: { eyes: 'wide', es: 1.12, brows: 'up', mouth: 'big', blush: 0.7 },
    angry: { eyes: 'open', brows: 'angry', mouth: 'shout' },
    annoyed: { eyes: 'open', brows: 'angry', squint: 0.35, mouth: 'flat' },
    sad: { eyes: 'open', brows: 'sad', mouth: 'frown' },
    crying: { eyes: 'closed', brows: 'sad', mouth: 'cry', tears: 1 },
    shocked: { eyes: 'wide', es: 1.2, brows: 'up', mouth: 'gasp', shock: 1 },
    panic: { eyes: 'wide', es: 1.1, brows: 'worried', mouth: 'wavy', sweat: 1 },
    nervous: { eyes: 'open', brows: 'worried', mouth: 'wavy', sweat: 1, dart: true },
    tired: { eyes: 'tired', lid: 0.55, bags: 1, brows: 'tired', mouth: 'flat' },
    dead: { eyes: 'wide', es: 1.05, bags: 1, brows: 'tired', mouth: 'flat', lookFixed: true, noBlink: true },
    suspicious: { eyes: 'open', squint: 0.5, brows: 'angry', mouth: 'flat', look: [0.8, 0] },
    dreamy: { eyes: 'happy', brows: 'up', mouth: 'smile', blush: 0.8, look: [0.4, -0.6] },
    embarrassed: { eyes: 'open', brows: 'worried', mouth: 'wavy', blush: 1, look: [-0.8, 0.3] },
    proud: { eyes: 'open', lid: 0.4, brows: 'smug', mouth: 'smile', tilt: -0.1, hy: -6 },
    sleepy: { eyes: 'closed', brows: 'tired', mouth: 'flat', bags: 0.6 },
    chewing: { eyes: 'open', brows: 'neutral', mouth: 'chew', lipsync: false },
    yawning: { eyes: 'closed', brows: 'up', mouth: 'yawn', lipsync: false },
  };
  // actions: what the arms (and body) do, in the hero's local units (hips at 0, shoulders at y -170, head ~ -290)
  const pt = (x, y, hand = 'open', extra) => Object.assign({ h: [x, y], hand }, extra || {});
  const ACTIONS = {
    idle: (o) => ({ armL: pt(-110, -10), armR: pt(110, -10) }),
    hold: (o) => ({ armL: pt(-110, -10), armR: pt(100, -60, 'hold', { prop: PROPS[o.prop] || remote }) }),
    point_up: (o, lt) => { const up = kf(lt, [[0, 0], [0.1, -0.25], [0.28, 1, ease.outBack]]); return { armL: o.prop ? pt(-80, -60, 'hold', { prop: PROPS[o.prop] }) : pt(-110, -10), armR: pt(lerp(110, 150, clamp(up)), lerp(-10, -380, up), up > 0.6 ? 'one' : 'fist', { fa: -PI / 2 - 0.1, bend: 0.2 }) }; },
    point: (o, lt) => ({ armL: pt(-110, -10), armR: pt(260, -270, 'point', { fa: -0.3 + Math.sin(lt * 9) * 0.04, bend: -0.2 }) }),
    point_viewer: (o, lt) => ({ armsFront: true, armL: pt(-110, -10), armR: pt(70, -220 + Math.sin(lt * 10) * 8, 'point', { fa: -PI / 2 - 0.2 }) }),
    shrug: () => ({ armL: pt(-220, -230, 'open'), armR: pt(220, -230, 'open'), brows: 'up', tilt: 0.1 }),
    facepalm: () => ({ armL: pt(-110, -10), armR: pt(30, -280, 'open', { bend: 0.6, noSmear: true }), eyes: 'closed', tilt: 0.12 }),
    hands_head: (o, lt) => ({ armL: pt(-120, -380 + Math.sin(lt * 18) * 8, 'open', { bend: -0.5 }), armR: pt(120, -380 + Math.cos(lt * 18) * 8, 'open', { bend: -0.5 }) }),
    cheer: (o, lt) => ({ armL: pt(-170, -440 + Math.sin(lt * 14) * 20, 'fist'), armR: pt(170, -440 + Math.cos(lt * 14) * 20, 'fist') }),
    heart: () => ({ armL: pt(-10, -120, 'open', { bend: 0.5 }), armR: pt(110, -10) }),
    wave: (o, lt) => ({ armL: pt(-110, -10), armR: pt(200 + Math.sin(lt * 12) * 40, -380, 'open', { noSmear: true }) }),
    thumbs_up: () => ({ armL: pt(-110, -10), armR: pt(160, -200, 'thumb') }),
    fist_shake: (o, lt) => ({ armL: pt(-120, -30, 'fist'), armR: pt(170 + Math.sin(lt * 26) * 22, -300 + Math.cos(lt * 26) * 22, 'fist', { noSmear: true }) }),
    rant: (o, lt) => ({ armL: pt(-200 + Math.sin(lt * 18) * 30, -300 + Math.cos(lt * 18) * 40, 'open', { noSmear: true }), armR: pt(150, -260 + Math.sin(lt * 11) * 30, 'point', { fa: -PI / 2 - 0.4, noSmear: true }) }),
    arms_crossed: () => ({ armsFront: true, armL: pt(70, -110, 'fist', { noSmear: true }), armR: pt(-70, -100, 'fist', { noSmear: true }), brows: 'angry' }),
    thinking: () => ({ armL: pt(-60, -90, 'fist'), armR: pt(40, -215, 'fist', { bend: 0.5 }), look: [0.6, -0.6] }),
    phone: () => ({ armR: pt(40, -150, 'hold', { prop: phoneProp(), noSmear: true }), armL: pt(-50, -130), look: [0, 0.8] }),
    eat: (o, lt) => { const c = (lt * 1.6) % 1, m = c < 0.5 ? ease.inOutQuad(c / 0.5) : 1 - ease.inOutQuad((c - 0.5) / 0.5); return { mouth: m > 0.8 ? 'o' : 'chew', lipsync: false, armR: pt(lerp(150, 40, m), lerp(-20, -250, m), 'fist', { propFront: m > 0.3 ? chip : null, bend: 0.4, noSmear: true }), armL: pt(-120, -40, 'hold', { prop: bag }) }; },
    drink: (o, lt) => { const m = clamp(Math.sin(lt * 2) * 1.2); return { armR: pt(lerp(120, 30, m), lerp(-60, -240, m), 'hold', { propFront: mug, noSmear: true }), armL: pt(-110, -10) }; },
    mash: (o, lt) => { const j = Math.sin(lt * 60) * 12; return { armsFront: true, lean: 0.06, look: [0, 0.4], armR: pt(40, -110 + j, 'fist', { noSmear: true, prop: remote }), armL: pt(-40, -100 - j, 'thumb', { noSmear: true }) }; },
    type: (o, lt) => ({ armsFront: true, look: [0, 0.5], armL: pt(-70, -60 + Math.max(0, Math.sin(lt * 30)) * -14, 'open', { noSmear: true }), armR: pt(70, -60 + Math.max(0, Math.sin(lt * 30 + 1.7)) * -14, 'open', { noSmear: true }) }),
    yawn_stretch: (o, lt) => { const y = clamp(lt / 0.35); return { mouth: 'yawn', eyes: 'closed', lipsync: false, sy: 1 + 0.08 * y, armL: pt(-120, lerp(-40, -520, y), 'fist', { bend: 0.1 }), armR: pt(120, lerp(-40, -520, y), 'fist', { bend: 0.1 }) }; },
    lean_back: (o, lt) => { const k = ease.outCubic(clamp(lt / 0.5)); return { y: 30 * k, sy: 1 - 0.08 * k, tilt: 0.08 * k, armL: pt(-80, -360, 'fist', { bend: -0.6 }), armR: pt(80, -360, 'fist', { bend: -0.6 }) }; },
    reach: (o, lt) => { const k = ease.outBack(clamp(lt / 0.4)); return { armL: pt(-110, -10), armR: pt(lerp(110, 320, k), lerp(-10, -200, k), 'open'), lean: -0.05 * k }; },
    hug_self: () => ({ armsFront: true, armL: pt(80, -150, 'open', { noSmear: true }), armR: pt(-80, -140, 'open', { noSmear: true }), tremble: true }),
    salute: () => ({ armL: pt(-110, -10), armR: pt(60, -330, 'open', { bend: 0.7, fa: -2.6 }) }),
  };
  // body motions over the shot (local time lt)
  const MOTIONS = {
    none: () => ({}),
    // cannonball: knees tucked and arms up while falling, then knees and arms settle after the landing
    plop: (lt) => {
      const land = 0.45;
      if (lt < land) { const k = ease.inQuad(clamp(lt / land)); return { y: lerp(-900, 0, k), sy: 1.12, sx: 0.9, eyes: 'wide', mouth: 'o', knees: [0.9, 0.9], armL: pt(-210, -400, 'open', { noSmear: true }), armR: pt(210, -400, 'open', { noSmear: true }) }; }
      const sq = spring(lt, land, 2.6, 6), u = ease.outCubic(clamp((lt - land) / 0.25)), kn = 0.9 * (1 - u);
      const r = { sy: 1 - 0.28 * sq, sx: 1 + 0.24 * sq, knees: [kn, kn] };
      if (u < 1) { r.armL = pt(lerp(-210, -110, u), lerp(-400, -10, u), 'open', { noSmear: true }); r.armR = pt(lerp(210, 110, u), lerp(-400, -10, u), 'open', { noSmear: true }); }
      return r;
    },
    jump: (lt) => { const k = Math.sin(clamp(lt / 0.5) * PI); return { y: -260 * k, sy: 1 + 0.12 * k, sx: 1 - 0.08 * k }; },
    slump: (lt) => { const k = ease.outCubic(clamp(lt / 0.8)); return { y: 70 * k, sy: 1 - 0.14 * k, lean: 0.12 * k, tilt: 0.2 * k }; },
    tremble: (lt) => ({ x: Math.sin(lt * 70) * 5 }),
    bounce: (lt) => ({ y: -Math.abs(Math.sin(lt * 7)) * 30, sy: 1 + 0.04 * Math.sin(lt * 14) }),
    stand_up: (lt) => { const st = spring(lt, 0, 2.4, 6); return { sy: 1 + 0.18 * st, sx: 1 - 0.12 * st }; },
    nod: (lt) => ({ tilt: Math.sin(lt * 8) * 0.06 }),
    freeze: () => ({ still: true, lookFixed: true }),
  };

  // held poses get acted in: a small anticipation away from the pose, an overshooting move into it, the
  // right arm a beat behind the left, then a living hold that drifts instead of freezing. Actions that already
  // animate themselves, and a pose carried over from the previous shot, are left alone.
  const PREV = new Map(S.SHOTS.map((s, i) => [s, S.SHOTS[i - 1]]));
  const SELF_ANIM = new Set(['idle', 'hold', 'point_up', 'reach', 'yawn_stretch', 'lean_back', 'eat', 'drink', 'mash', 'type', 'phone']);
  const ASYM = new Set(['cheer', 'shrug', 'hands_head', 'yawn_stretch', 'lean_back']);
  const REST_H = { armL: [-110, -10], armR: [110, -10] };
  function actIn(a, sh, lt) {
    const prev = PREV.get(sh), carried = prev && prev.action === sh.action && prev.scene === sh.scene;
    for (const [k, delay, ph] of [['armL', 0, 0], ['armR', 0.05, 1.9]]) {
      const A = a[k]; if (!A || !A.h || A.prop || A.propFront || A.hand === 'hold') continue;
      let h = A.h.slice(), hand = A.hand;
      if (ASYM.has(sh.action) && k === 'armL') h[1] += 18;
      if (!SELF_ANIM.has(sh.action)) {
        if (!carried) {
          const l = lt - delay, r = REST_H[k];
          const e = l < 0.1 ? -0.12 * sstep(l / 0.1) : lerp(-0.12, 1, ease.outBack(clamp((l - 0.1) / 0.24)));
          h = [lerp(r[0], h[0], e), lerp(r[1], h[1], e)];
          if (e < 0.5) hand = 'open';
        }
        const d = sstep(lt / 0.4); // the hold breathes
        h[0] += d * Math.sin(lt * 1.7 + ph) * 5; h[1] += d * Math.cos(lt * 1.3 + ph) * 5;
      }
      a[k] = Object.assign({}, A, { h, hand });
    }
    return a;
  }

  // a full pose for the hero in a shot
  function heroPose(sh, base, u) {
    const lt = Math.max(0, u - sh.at); // never pose from before the shot began (no false smear on the first frame)
    const m = MOODS[sh.mood] || MOODS.neutral;
    const a = actIn((ACTIONS[sh.action] || ACTIONS.idle)(sh, lt), sh, lt);
    const mo = (MOTIONS[sh.motion] || MOTIONS.none)(lt);
    const { x: ax = 0, y: ay = 0, ...ar } = a, { x: mx = 0, y: my = 0, ...mr } = mo;
    const p = Object.assign({ lid: 0 }, base, m, ar, mr);
    p.x = (base.x || 0) + ax + mx; p.y = (base.y || 0) + ay + my;
    if (m.dart) p.look = [clamp(Math.sin(u * 4.5) * 3, -1, 1) * 0.9, -0.3];
    if (!m.noBlink && !p.lid) p.lid = blink(u, 3);
    if (p.lid == null) p.lid = 0;
    const lips = sh.lipsync !== false && m.lipsync !== false && a.lipsync !== false && !p.still;
    p.lips = lips;
    p.talk = lips ? talk(u) * (sh.talkScale || 1) : 0;
    p.mw = lips ? vis(u)[1] : 1;
    p.env = lips ? talkEnv(u) : 0;
    if (sh.blanket) p.blanket = true;
    if (sh.fx.includes('sweat')) p.sweat = 1;
    if (sh.fx.includes('tears')) p.tears = 1;
    if (sh.fx.includes('blush')) p.blush = 0.9;
    if (a.tremble) p.x += Math.sin(u * 70) * 4;
    return p;
  }
  // talk-driven beat gestures + punch-word accents + automatic smears and squash
  function life(p, t) {
    if (!p.lips || p.still) return p;
    const g = talkEnv(t) * (0.75 + 0.25 * Math.sin(t * 2.3)), ac = accent(t);
    for (const [a, sd] of [['armL', -1], ['armR', 1]]) {
      const A = p[a]; if (!A || !A.h || A.noSmear || A.hand === 'hold' || A.prop || A.propFront) continue;
      const ph = Math.sin(t * 3.1 + (sd > 0 ? 1.3 : 0));
      p[a] = Object.assign({}, A, { h: [A.h[0] + sd * g * 14, A.h[1] - g * (16 + 10 * ph) - ac * 14] });
    }
    p.es = (p.es || 1) * (1 + 0.07 * ac); p.hy = (p.hy || 0) + 6 * ac; p.tilt = (p.tilt || 0) - 0.04 * ac;
    return p;
  }
  function guy(ctx, P, t, cast) {
    const p = life(P(t), t), q = life(P(t - 0.05), t - 0.05);
    const vy = (p.y - q.y) / 0.05;
    // the hair trails the head: offset against its recent motion (head position plus tilt), clamped
    const hx = (p.x - q.x) + ((p.tilt || 0) - (q.tilt || 0)) * 300, hyv = (p.y - q.y) + ((p.hy || 0) - (q.hy || 0));
    if (!p.still) p.hairLag = [clamp(-hx * 0.5, -14, 14), clamp(-hyv * 0.5, -14, 14)];
    if (Math.abs(vy) > 400 && !p.still) { const k = Math.min(0.18, Math.abs(vy) / 8000); p.sy = (p.sy || 1) * (1 + k); p.sx = (p.sx || 1) * (1 - k * 0.7); }
    for (const a of ['armL', 'armR']) if (p[a] && q[a] && p[a].h && q[a].h && !p[a].noSmear) { const d = Math.hypot(p[a].h[0] - q[a].h[0], p[a].h[1] - q[a].h[1]); if (d > 45) p[a] = Object.assign({}, p[a], { smear: q[a].h }); }
    withPal(cast || HERO, () => T.guy(ctx, p));
    return p;
  }
  const label = (txt, col = '#7E5A8A') => (c) => { c.save(); c.translate(0, -186 - 104 - 80); const w = Math.max(160, txt.length * 26 + 50); G.rrect(c, -w / 2, -22, w, 46, 20, { fill: col, lw: 6, seed: 1340, stroke: INK }); G.text(c, txt, 0, 14, { size: 30, fam: 'Bungee', color: '#FFF', align: 'center', boil: 0 }); c.restore(); };

  // ================= SETS =================
  const MODE = (sh) => sh.time || 'evening';
  const skyOf = (m) => (m === 'day' ? 'morning' : m);
  const lightOf = (m) => (m === 'day' ? null : m);
  const HIP = [540, 1185];
  function sofaRoom(ctx, t, sh, chars) {
    const mode = MODE(sh);
    Wd.livingFront(ctx, t, mode === 'day' ? 'evening' : mode, { sky: skyOf(mode) });
    G.rrect(ctx, 70, 1170, 940, 210, 40, { fill: '#B9573F', lw: 6, seed: 850, stroke: INK, amp: 0.7 });
    G.rrect(ctx, 110, 1130 + (sh._cushion || 0), 860, 80, 34, { fill: '#D67A60', lw: 6, seed: 851, stroke: INK, amp: 0.7 });
    catOnSofa(ctx, t, sh);
    chars();
    for (const sd of [0, 1]) G.rrect(ctx, sd ? 920 : 30, 1000, 130, 380, 50, { fill: '#B9573F', lw: 6, seed: 852 + sd, stroke: INK, amp: 0.7 });
    G.ellipse(ctx, 540, 1720, 500, 120, { fill: '#E9D2A6', lw: 6, seed: 855, stroke: INK, amp: 0.7 });
    Wd.coffeeTable(ctx, 200, 1560, 680, sh.snacks ?? 1, 860);
    const lm = lightOf(mode);
    if (lm) Wd.light(ctx, lm, { x: 540, y: 860, r: 1200, tv: lm !== 'dawn' ? Wd.tvLight(t) : null });
  }
  const CAT = {
    asleep: { eyes: 'closed', zzz: 1 },
    judging: { eyes: 'open', lid: 0.55, mouth: 'flat', look: [0.15, 0] },
    watching: { eyes: 'open', lid: 0.2, look: [0.8, -0.2] },
    shocked: { eyes: 'wide', mouth: 'o', look: [0, -1] },
    facepalm: { eyes: 'open', lid: 0.5, paw: 'face', mouth: 'flat' },
  };
  function catOnSofa(ctx, t, sh) {
    if (!sh.cat || sh.cat === 'none') return;
    const c = Object.assign({ x: 250, y: 1180, s: 0.62, lid: 0.45, eyes: 'closed', mouth: 'w' }, CAT[sh.cat] || {});
    if (sh.cat === 'shocked') c.y -= 220 * Math.max(0, Math.sin(clamp((t - sh.at) / 0.45) * PI));
    if (sh.cat === 'facepalm') { const k = (t - sh.at - 0.2) / 0.22; if (k <= 0) c.paw = null; c.pawK = ease.outBack(clamp(k)); }
    T.cat(ctx, c);
  }
  // TV content for this shot
  function setTV(sh) {
    const sc = sh.screen || {};
    Wd.TV = Object.assign({}, BASE_TV, EP.tv || {}, sc.texts || {});
    const st = sc.state || 'show', ep = sc.episode || 1;
    Wd.tvAt = (t) => [st, Math.max(0, t - sh.at), ep, sc.pressAt != null ? sc.pressAt : 1.2];
  }
  const BASE_TV = Object.assign({}, Wd.TV);

  const SCENES = {};
  SCENES.sofa = (ctx, t, sh) => sofaRoom(ctx, t, sh, () => guy(ctx, (u) => heroPose(sh, { x: HIP[0], y: HIP[1], s: 1.25, pose: 'sit' }, u), t));
  // consecutive standing shots alternate left and right of centre with a slight lean, so a cut reads as a cut
  const STAND_SIDE = new Map(); { let n = 0, last = null; for (const q of S.SHOTS) { if (q.scene === 'stand' || q.scene === 'void') { n = last === q.scene ? n + 1 : 0; STAND_SIDE.set(q, n % 2 ? 1 : n ? -1 : 0); } last = q.scene; } }
  const standBase = (sh, y, s) => { const sd = STAND_SIDE.get(sh) || 0; return { x: 540 + sd * 80, y, s, pose: 'stand', lean: -sd * 0.03 }; };
  SCENES.stand = (ctx, t, sh) => sofaRoom(ctx, t, Object.assign({}, sh, { cat: sh.cat }), () => guy(ctx, (u) => heroPose(sh, standBase(sh, 1620, 1.25), u), t));
  SCENES.tvBack = (ctx, t, sh) => {
    const mode = MODE(sh);
    Wd.livingBack(ctx, t, { tvY: 480, tvW: 860 });
    Wd.sofaBack(ctx, 1480);
    if (sh.blanket) G.poly(ctx, [[260, 1920], [300, 1380], [420, 1180], [540, 1150], [660, 1180], [780, 1380], [820, 1920]], { fill: '#4C72B6', lw: 7, seed: 1350, stroke: INK, step: 20 });
    else withPal(HERO, () => T.guyBack(ctx, { x: 540, y: 1480, s: 1.35, tilt: ['shocked', 'panic', 'sad'].includes(sh.mood) ? 0.1 * clamp((t - sh.at) / 0.4) : 0 }));
    Wd.light(ctx, mode === 'day' ? 'evening' : mode, { x: 540, y: 760, r: 1400, tv: Wd.tvLight(t) });
  };
  SCENES.tvScreen = (ctx, t, sh) => { ctx.fillStyle = '#2E3D5F'; ctx.fillRect(0, 0, W, H); Wd.tv(ctx, 30, 640, 1020, t); Wd.light(ctx, 'night', { x: 540, y: 930, r: 1300, tv: Wd.tvLight(t) }); };
  SCENES.kitchen = (ctx, t, sh) => {
    const open = sh.open === false ? 0 : clamp((t - sh.at - 0.2) / 0.3);
    Wd.kitchen(ctx, t, open, { note: sh.note });
    guy(ctx, (u) => heroPose(sh, { x: 840, y: 1420, s: 0.95, pose: 'stand' }, u), t);
    if (MODE(sh) !== 'day') Wd.light(ctx, 'fridge', { x: 560, y: 900, r: open > 0 ? 1300 : 700 }); // daytime kitchens are lit by the day
  };
  SCENES.fridgeInside = (ctx, t, sh) => {
    ctx.fillStyle = '#1C2140'; ctx.fillRect(0, 0, W, H);
    guy(ctx, (u) => heroPose(sh, { x: 540, y: 1260, s: 1.75, pose: 'sit', legsOff: true }, u), t);
    ctx.fillStyle = '#EEF4FA';
    ctx.fillRect(0, 0, W, 170); ctx.fillRect(0, 1560, W, H - 1560); ctx.fillRect(0, 0, 110, H); ctx.fillRect(W - 110, 0, 110, H);
    G.line(ctx, [[110, 170], [W - 110, 170], [W - 110, 1560], [110, 1560], [110, 170]], { lw: 8, seed: 1371 });
    G.rrect(ctx, 150, 1440, 130, 200, 14, { fill: '#FFFFFF', lw: 6, seed: 1372, stroke: INK }); G.text(ctx, 'MILK', 215, 1540, { size: 30, fam: 'Bungee', color: '#4C72B6', align: 'center', boil: 0 });
    G.ellipse(ctx, 820, 1530, 130, 60, { fill: '#E6402E', lw: 6, seed: 1373, stroke: INK }); G.rrect(ctx, 420, 1470, 220, 120, 20, { fill: '#F2B84B', lw: 6, seed: 1374, stroke: INK });
    G.rrect(ctx, 240, 80, 160, 130, 12, { fill: '#7BC86A', lw: 6, seed: 1375, stroke: INK }); G.rrect(ctx, 650, 60, 120, 160, 40, { fill: '#FFF3C4', lw: 6, seed: 1376, stroke: INK });
    Wd.light(ctx, 'fridge', { x: 540, y: 800, r: 1100 });
    ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.25; ctx.fillStyle = '#FFF2B0'; ctx.fillRect(0, 0, W, H); ctx.restore();
  };
  function bedroomBase(ctx, t, sh) {
    const mode = MODE(sh);
    Wd.bedroom(ctx, t, skyOf(mode));
    if (sh.curtains !== false) {
      if (mode === 'day') { ctx.fillStyle = '#E8CFA6'; ctx.fillRect(570, 270, 90, 440); ctx.fillRect(950, 270, 90, 440); } // drawn back in daylight
      else { ctx.fillStyle = '#5A3E6E'; ctx.fillRect(600, 270, 200, 440); ctx.fillRect(810, 270, 200, 440); }
    }
    Wd.bedHead(ctx); Wd.pillow(ctx);
  }
  SCENES.bed = (ctx, t, sh) => {
    bedroomBase(ctx, t, sh);
    guy(ctx, (u) => heroPose(sh, { x: 440, y: 1240, s: 1.15, pose: 'sit', legsOff: true }, u), t);
    Wd.duvet(ctx, 1230);
    Wd.nightstand(ctx, t, sh.bedClock || '6:07');
    if (MODE(sh) !== 'day') Wd.light(ctx, 'late', { x: 440, y: 900, r: 1100 });
    if (sh.action === 'phone') { ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.45; const g = ctx.createRadialGradient(440, 840, 40, 440, 840, 520); g.addColorStop(0, '#9FD4FF'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  };
  SCENES.bedEmpty = (ctx, t, sh) => {
    Wd.bedroom(ctx, t, skyOf(MODE(sh))); Wd.bedHead(ctx); Wd.pillow(ctx); Wd.duvet(ctx, 1120); Wd.nightstand(ctx, t, sh.bedClock || '6:00');
    const k = clamp((t - sh.at - 0.2) / 0.9);
    for (let i = 0; i < 3; i++) {
      const kk = clamp(k * 1.3 - i * 0.15); if (kk >= 1) continue;
      const x = lerp(440 + i * 40, 820 - i * 30, ease.inOutQuad(kk)), y = lerp(960 - i * 50, 420 + i * 40, ease.inOutQuad(kk)) + Math.sin(t * 9 + i) * 14;
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 6 + i) * 0.2);
      for (const sd of [-1, 1]) { ctx.save(); ctx.rotate(sd * (0.3 + 0.4 * Math.sin(t * 30))); G.ellipse(ctx, sd * 46, -20, 30, 14, { fill: '#FFFFFF', lw: 5, seed: 1300 + i + sd, stroke: INK }); ctx.restore(); }
      G.text(ctx, 'Z', 0, 30, { size: 90 - i * 14, fam: 'Bungee', color: '#FFFFFF', stroke: INK, strokeW: 12, align: 'center', boil: 0.4 });
      ctx.restore();
    }
    if (MODE(sh) !== 'day') Wd.light(ctx, 'dawn', { x: 800, y: 480, r: 1500 });
  };
  SCENES.flop = (ctx, t, sh) => {
    Wd.bedroom(ctx, t, skyOf(MODE(sh))); Wd.bedHead(ctx); Wd.pillow(ctx, 300, 1060); Wd.duvet(ctx, 1150); Wd.nightstand(ctx, t, sh.bedClock || '6:05');
    const t0 = sh.at + 0.2, land = t0 + 0.33;
    const fall = t < t0 ? 0 : t < land ? ease.inQuad((t - t0) / (land - t0)) : 1;
    const b = spring(t, land, 3, 7);
    guy(ctx, () => ({ x: 760, y: 1200 - (t > land ? Math.abs(b) * 40 : 0), s: 0.92, rot: -fall * (PI / 2) + (t > land ? b * 0.08 : 0), pose: 'stand', shadow: false, eyes: fall > 0 && fall < 1 ? 'wide' : 'closed', mouth: fall > 0 && fall < 1 ? 'o' : 'smile', brows: 'neutral', armL: pt(-100, 10, 'open', { noSmear: true }), armR: pt(100, 10, 'open', { noSmear: true }) }), t);
    Wd.light(ctx, 'dawn', { x: 800, y: 480, r: 1500 });
  };
  SCENES.cat = (ctx, t, sh) => {
    ctx.fillStyle = '#2B2F55'; ctx.fillRect(0, 0, W, H);
    G.rrect(ctx, -40, 1240, W + 80, 800, 60, { fill: '#B9573F', lw: 6, seed: 1390, stroke: INK });
    const st = sh.cat && CAT[sh.cat] ? sh.cat : 'judging';
    const c = Object.assign({ x: 540, y: 1300, s: 2.0, eyes: 'open', lid: 0.5, mouth: 'flat', look: [0, 0] }, CAT[st]);
    if (st === 'facepalm') { const k = (t - sh.at - 0.15) / 0.22; c.paw = k > 0 ? 'face' : null; c.pawK = ease.outBack(clamp(k)); }
    if (st === 'judging') c.lid = kf(t - sh.at, [[0.2, 0.1], [0.6, 1], [0.9, 0.55]]);
    T.cat(ctx, c);
    Wd.light(ctx, lightOf(MODE(sh)) || 'evening', { x: 540, y: 800, r: 1300 });
  };
  function branchSky(ctx, t, mode) {
    Wd.sky(ctx, 0, 0, W, H, mode, t);
    G.limb(ctx, [[-40, 1180], [400, 1130], [760, 1170], [1120, 1100]], { color: '#6B4A32', lw: 54, outline: 7, seed: 1400 });
    G.limb(ctx, [[560, 1150], [700, 1020], [780, 960]], { color: '#6B4A32', lw: 26, outline: 6, seed: 1401 });
    for (let i = 0; i < 6; i++) G.ellipse(ctx, 160 + i * 170, 1120 - (i % 2) * 50, 50, 24, { fill: '#5FAF6A', lw: 5, seed: 1402 + i, stroke: INK });
  }
  SCENES.birds = (ctx, t, sh) => {
    branchSky(ctx, t, skyOf(MODE(sh)));
    const B = [['#5AA0E0', 260, 0], ['#E05A6A', 540, 0.12], ['#F2C230', 820, 0.24]];
    if (sh.cam === 'close') { T.bird(ctx, { x: 520, y: 900, s: 5, color: '#E05A6A', sing: Math.max(0, Math.sin(t * 16)), seed: 9 }); T.notes(ctx, 820, 700, t, 1, 5); return; }
    B.forEach(([c, x, d], i) => {
      const k = pop(t, sh.at + 0.06 + d, 0.3), sing = Math.max(0, Math.sin(t * 14 + i * 2));
      ctx.save(); ctx.translate(x, 1100); ctx.scale(k, k); T.bird(ctx, { x: 0, y: -50, s: 2.2, color: c, sing, facing: i === 2 ? -1 : 1, seed: i }); ctx.restore();
      if (k > 0.9) T.notes(ctx, x + 40, 900, t, 1, i);
    });
  };
  // two characters: the hero (left) and a second one (right): another cast member or a second self
  SCENES.twoShot = (ctx, t, sh) => {
    const mode = MODE(sh), w = sh.with || {};
    if (sh.bg === 'room') { sofaRoom(ctx, t, Object.assign({}, sh, { cat: 'none' }), () => {}); ctx.fillStyle = 'rgba(0,0,0,0)'; }
    else { burstBG(ctx, t, sh.bgColors || ['#3B4A82', '#2E3D6A']); ctx.fillStyle = '#B5784B'; ctx.fillRect(0, 1500, W, H); G.line(ctx, [[0, 1500], [W, 1500]], { lw: 6, seed: 1330 }); }
    const other = (EP.cast && EP.cast.extras && EP.cast.extras[w.who]) || null;
    const inter = sh.interaction || 'talk';
    const pump = inter === 'handshake' ? Math.sin(clamp((t - sh.at - 0.3) / 1.2) * PI * 5) * 40 : 0;
    const me = (u, sd, mood, isHero) => {
      const m = MOODS[mood] || MOODS.neutral;
      const lt = u - sh.at;
      const p = Object.assign({ x: 540 + sd * 250, y: 1680, s: 0.92, pose: 'stand', lid: blink(u, 4 + sd), look: [-sd * 0.8, 0], tilt: sd * 0.05 }, m);
      const near = sd < 0 ? 'armR' : 'armL', far = sd < 0 ? 'armL' : 'armR';
      if (inter === 'handshake') { p[near] = pt(-sd * 270, (1000 + pump - 1680) / 0.92 + 175, 'fist', { bend: 0.25, noSmear: true }); p[far] = pt(sd * 110, -30); }
      else if (inter === 'argue') { p[near] = pt(-sd * (230 + Math.sin(lt * 20 + sd) * 20), -260, 'point', { fa: sd < 0 ? -0.2 : PI + 0.2, noSmear: true }); p[far] = pt(sd * 150, -240 + Math.sin(lt * 16) * 30, 'fist', { noSmear: true }); }
      else if (inter === 'hug') { p.x = 540 + sd * 150; p[near] = pt(-sd * 200, -170, 'open', { noSmear: true }); p[far] = pt(sd * 110, -30); }
      else { p[near] = pt(-sd * 110, -30); p[far] = pt(sd * 110, -30); }
      const speaking = isHero ? sh.speaker !== 'other' : sh.speaker === 'other';
      p.lips = speaking && sh.lipsync !== false;
      p.talk = p.lips ? talk(u) : 0;
      p.mw = p.lips ? vis(u)[1] : 1;
      p.env = p.lips ? talkEnv(u) : 0;
      if (!isHero && w.label) p.prop = label(w.label, w.labelColor);
      if (isHero && sh.heroLabel) p.prop = label(sh.heroLabel, '#4C72B6');
      return p;
    };
    guy(ctx, (u) => me(u, -1, sh.mood, true), t);
    guy(ctx, (u) => me(u, 1, w.mood || 'neutral', false), t, w.who === 'self' ? HERO : other);
    if (inter === 'handshake' && t > sh.at + 0.2) for (let i = 0; i < 6; i++) { const a = (i / 6) * 2 * PI + t * 2; G.star(ctx, 540 + Math.cos(a) * 90, 1000 + pump + Math.sin(a) * 60, 18, { fill: '#FFE38A', rot: t * 3 }); }
    if (sh.bg === 'room') { const lm = lightOf(mode); if (lm) Wd.light(ctx, lm, { x: 540, y: 900, r: 1300 }); }
  };
  // abstract background (burst / flat) with the hero standing: for big reactions, imagined scenes, "me inside"
  function burstBG(ctx, t, cols = ['#FFD23A', '#FF8A3A'], cx = W / 2, cy = 820) {
    ctx.fillStyle = cols[1]; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(t * 0.25);
    for (let i = 0; i < 20; i++) { if (i % 2) continue; ctx.fillStyle = cols[0]; const a0 = (i / 20) * 2 * PI, a1 = ((i + 1) / 20) * 2 * PI; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a0) * 2400, Math.sin(a0) * 2400); ctx.lineTo(Math.cos(a1) * 2400, Math.sin(a1) * 2400); ctx.fill(); }
    ctx.restore();
  }
  const BG = { yellow: ['#FFE38A', '#FFC23A'], red: ['#FF6A5A', '#E6402E'], blue: ['#4A5CA0', '#34457E'], pink: ['#FF9FC0', '#F07AA0'], green: ['#8FD68A', '#62B86A'], purple: ['#8E6ABF', '#6E4E9E'], dark: ['#2A2440', '#1A1628'] };
  SCENES.void = (ctx, t, sh) => {
    burstBG(ctx, t, BG[sh.bg] || BG.yellow);
    guy(ctx, (u) => heroPose(sh, standBase(sh, 1700, 1.3), u), t);
  };
  // a full-screen title card (SEASON 2, 3 HOURS LATER, ...): the big text comes from shot.card
  SCENES.card = (ctx, t, sh) => {
    const c = sh.card || {}, cols = BG[c.bg || 'dark'] || BG.dark;
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, cols[1]); g.addColorStop(1, G.tint(cols[1], -0.35)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const k = clamp((t - sh.at) / 0.35);
    ctx.save(); ctx.translate(W / 2, 840); ctx.scale(lerp(1.5, 1, ease.outCubic(k)), lerp(1.5, 1, ease.outCubic(k))); ctx.globalAlpha = k;
    fitText(ctx, c.big || '...', 0, 0, 150, W - 160, { fam: 'Bungee', color: '#FFFFFF', stroke: INK, strokeW: 16 });
    ctx.restore();
    if (c.sub && t > sh.at + 0.35) fitText(ctx, c.sub, W / 2, 1000, 60, W - 200, { fam: 'Bungee', color: c.subColor || '#FFD23F', stroke: INK, strokeW: 10, alpha: clamp((t - sh.at - 0.35) / 0.3) });
  };
  // a desk with a laptop (work, studying, gaming, scrolling)
  SCENES.desk = (ctx, t, sh) => {
    const mode = MODE(sh);
    ctx.fillStyle = '#D9E2EC'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#CDD7E3'; for (let x = 0; x < W; x += 140) ctx.fillRect(x, 0, 60, 1200);
    Wd.window(ctx, 640, 260, 320, 380, skyOf(mode), t, 1500);
    G.rrect(ctx, 90, 320, 360, 260, 8, { fill: '#F7F1E6', lw: 5, seed: 1510, stroke: G.tint('#F7F1E6', -0.6), weight: false });
    ['#FFE36A', '#9FD4FF', '#FF9FB8'].forEach((c, i) => { ctx.save(); ctx.translate(150 + i * 110, 400 + (i % 2) * 70); ctx.rotate((i - 1) * 0.08); G.rrect(ctx, -44, -40, 88, 84, 4, { fill: c, lw: 4, seed: 1511 + i, stroke: G.tint(c, -0.6), weight: false }); ctx.restore(); });
    ctx.fillStyle = '#8A93A6'; ctx.fillRect(0, 1240, W, H - 1240);
    const sd = (!sh.action || sh.action === 'idle') ? Object.assign({}, sh, { action: 'type' }) : sh;
    guy(ctx, (u) => heroPose(sd, { x: 540, y: 1180, s: 1.15, pose: 'sit', legsOff: true }, u), t);
    // desk + laptop (in front of him)
    G.rrect(ctx, -20, 1250, W + 40, 90, 14, { fill: '#B8794A', lw: 6, seed: 1520, stroke: INK });
    G.rrect(ctx, 40, 1330, 60, 600, 8, { fill: '#9A5F36', lw: 6, seed: 1521, stroke: INK }); G.rrect(ctx, W - 100, 1330, 60, 600, 8, { fill: '#9A5F36', lw: 6, seed: 1522, stroke: INK });
    ctx.save(); ctx.translate(540, 1250);
    G.poly(ctx, [[-230, 0], [-200, -260], [200, -260], [230, 0]], { fill: '#3A3F4E', lw: 6, seed: 1523, stroke: INK, step: 30 });
    G.text(ctx, '', 0, -120, { size: 30 });
    G.ellipse(ctx, 0, -130, 26, 26, { fill: '#E7ECF3', lw: 0, seed: 1524 });
    ctx.restore();
    G.rrect(ctx, 760, 1170, 80, 90, 14, { fill: '#F3EDE2', lw: 6, seed: 1525, stroke: INK });
    const lm = lightOf(mode);
    if (lm) Wd.light(ctx, lm === 'dawn' ? 'dawn' : 'late', { x: 540, y: 950, r: 1200 });
    ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = lm ? 0.4 : 0.15; const g = ctx.createRadialGradient(540, 1000, 40, 540, 1000, 560); g.addColorStop(0, '#9FD4FF'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
  };
  // outside: street / park, the hero standing
  SCENES.outside = (ctx, t, sh) => {
    const mode = MODE(sh);
    Wd.sky(ctx, 0, 0, W, 1450, skyOf(mode), t);
    ctx.fillStyle = mode === 'day' ? '#7BBF6A' : '#3E5A48'; ctx.fillRect(0, 1350, W, H);
    G.line(ctx, [[0, 1350], [W, 1350]], { lw: 6, seed: 1600 });
    ctx.fillStyle = mode === 'day' ? '#BFB6A6' : '#5E5A66'; ctx.beginPath(); ctx.moveTo(380, 1350); ctx.lineTo(700, 1350); ctx.lineTo(900, H); ctx.lineTo(180, H); ctx.fill();
    for (const [x, s] of [[130, 1], [950, 0.8]]) { G.rrect(ctx, x - 20 * s, 1050, 40 * s, 320, 10, { fill: '#6B4A32', lw: 6, seed: 1601 + x, stroke: INK }); G.ellipse(ctx, x, 980, 150 * s, 170 * s, { fill: mode === 'day' ? '#5FAF6A' : '#2F5A3E', lw: 6, seed: 1603 + x, stroke: INK }); }
    guy(ctx, (u) => heroPose(sh, { x: 540, y: 1580, s: 1.0, pose: 'stand' }, u), t);
    const lm = lightOf(mode);
    if (lm) Wd.light(ctx, lm, { x: 540, y: 900, r: 1500 });
  };
  // an object close-up dropping onto the table with a sound word
  SCENES.insert = (ctx, t, sh) => {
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
  // the hero's arm reaching into frame with the remote (turning the TV off/on)
  SCENES.tvRemote = (ctx, t, sh) => {
    Wd.livingBack(ctx, t, { tvY: 480, tvW: 860 });
    const k = ease.outBack(clamp((t - sh.at - 0.1) / 0.3));
    const A = [1240, 2200], Hd = [lerp(1240, 700, k), lerp(2200, 1250, k)];
    G.limb(ctx, T.bez(A, [980, 1900], Hd, 10), { color: palFor(HERO).hoodie, lw: 120, outline: 8, seed: 1420 });
    ctx.save(); ctx.translate(Hd[0], Hd[1]); ctx.scale(1.8, 1.8); ctx.translate(-Hd[0], -Hd[1]); remote(ctx, Hd, -2.4); withPal(HERO, () => T.hand(ctx, Hd[0], Hd[1], -2.4, 'fist', 1421, T.PAL.skin)); ctx.restore();
    Wd.light(ctx, lightOf(MODE(sh)) || 'evening', { x: 540, y: 760, r: 1500, tv: Wd.tvLight(t) });
  };

  // ---------- where the face is in each scene (frame coords), for the cameras ----------
  const FACE = { sofa: [540, 823], stand: [540, 1100], kitchen: [860, 1000], fridgeInside: [540, 750], bed: [440, 860], twoShot: [540, 1150], void: [540, 1110], desk: [540, 830], outside: [540, 1120], cat: [540, 1080], tvBack: [540, 900], tvScreen: [540, 930], birds: [540, 950], insert: [560, 1450], bedEmpty: [540, 900], flop: [540, 1000], card: [540, 960], tvRemote: [540, 900] };
  const ZOOM = { face: 1.5, close: 2.2, medium: 1.18, wide: 1.0 };
  function camFor(sh) {
    const f = FACE[sh.scene] || [540, 960];
    const kind = sh.cam || 'medium';
    let z = ZOOM[kind] || ZOOM[kind.replace(/_.*/, '')] || 1.15;
    if (['tvScreen', 'card', 'birds', 'bedEmpty', 'flop', 'tvRemote', 'fridgeInside', 'cat', 'twoShot', 'insert'].includes(sh.scene)) z = sh.scene === 'insert' ? 1.9 : sh.scene === 'cat' ? (kind === 'close' ? 1.25 : 1.0) : kind === 'close' ? 1.2 : 1.0;
    if (sh.scene === 'tvBack') z = kind === 'close' ? 1.25 : 1.0;
    const focus = z <= 1.0 ? [540, 960] : f;
    const dur = Math.max(0.3, sh.end - sh.at);
    return (s) => {
      const u = clamp((s.t - sh.at) / dur);
      let zz = z;
      if (sh.camMove === 'push' || (sh.camMove == null && z > 1)) zz = z * lerp(1, 1.07, ease.inOutQuad(u));
      if (sh.camMove === 'pull') zz = z * lerp(1.12, 1, ease.outCubic(u));
      if (sh.camMove === 'crash') zz = z * lerp(1, 1.1, ease.outBack(clamp((s.t - sh.at) / 0.18))); // a snap push-in that lands and holds
      const yOff = sh.scene === 'tvBack' || sh.scene === 'tvRemote' ? -150 : sh.scene === 'tvScreen' ? 930 - H / 2 : focus[1] - H / 2 + (z > 1.3 ? 40 : 0);
      const cam = { x: z <= 1.0 ? 0 : focus[0] - W / 2, y: z <= 1.0 && !['tvBack', 'tvScreen', 'tvRemote'].includes(sh.scene) ? 0 : yOff, zoom: zz, rot: sh.camMove === 'dutch' ? -0.1 : 0 };
      if (sh.camMove === 'handheld' || sh.fx.includes('handheld')) { const hh = Shots.handheld(10)(s); cam.x += hh.x || 0; cam.y += hh.y || 0; }
      for (const st of sh.stamps) if (st.hit) { const k = Shots.shake(24, st.t, 7)(s); cam.x += (k.x || 0); cam.y += (k.y || 0); }
      if (sh.fx.includes('shake')) { const k = Shots.shake(26, sh.at + 0.05, 6)(s); cam.x += (k.x || 0); cam.y += (k.y || 0); }
      return cam;
    };
  }

  // ---------- effects drawn over a shot ----------
  function speedLines(ctx, cx, cy, t, k = 1, col = '#FFFFFF') {
    ctx.save(); ctx.globalAlpha *= 0.55 * k; ctx.strokeStyle = col; ctx.lineCap = 'round';
    for (let i = 0; i < 36; i++) { const a = (i / 36) * 2 * PI + U.hash(i, Math.floor(t * 12)) * 0.15; const r0 = 520 + U.hash(i, 5, Math.floor(t * 12)) * 160; ctx.lineWidth = 6 + U.hash(i, 3) * 10; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); ctx.lineTo(cx + Math.cos(a) * 1500, cy + Math.sin(a) * 1500); ctx.stroke(); }
    ctx.restore();
  }
  function stamp(ctx, txt, x, y, t, t0, o = {}) {
    const dur = o.dur || 0.7;
    if (t < t0 || t > t0 + dur) return;
    const k = pop(t, t0, 0.14), out = clamp((t - t0 - dur + 0.15) / 0.15);
    ctx.save(); ctx.translate(x, y); ctx.rotate(o.rot ?? -0.12); ctx.scale(k * (1 + out * 0.3), k * (1 + out * 0.3)); ctx.globalAlpha *= 1 - out;
    fitText(ctx, txt, 0, 0, o.size || 120, W - 160, { fam: 'Bungee', color: o.color || '#FFD23A', stroke: INK, strokeW: 16, boil: 0.5 });
    ctx.restore();
  }
  function fitText(ctx, txt, x, y, size, maxW, o) {
    const w = G.measure(ctx, txt, size, o.fam || 'Inter', o.weight || 800);
    const k = Math.min(1, maxW / Math.max(1, w));
    ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
    G.text(ctx, txt, 0, 0, Object.assign({ size, align: 'center', boil: 0 }, o));
    ctx.restore();
  }
  function vein(ctx, x, y, t) { const vk = 1 + 0.15 * Math.sin(t * 20); ctx.save(); ctx.translate(x, y); ctx.scale(vk, vk); for (let i = 0; i < 4; i++) { ctx.save(); ctx.rotate(i * PI / 2); G.limb(ctx, [[8, 8], [30, 14], [34, 36]], { color: '#E6402E', lw: 12, outline: 4, seed: 1380 + i }); ctx.restore(); } ctx.restore(); }
  function underFX(ctx, t, sh) { // behind the scene's characters is not possible for every set; rays/burst go first
    const f = FACE[sh.scene] || [540, 900];
    if (sh.fx.includes('burst')) burstBG(ctx, t, BG[sh.bg] || BG.red, f[0], f[1]);
  }
  function overFX(ctx, t, sh) {
    const f = FACE[sh.scene] || [540, 900], lt = t - sh.at;
    if (sh.fx.includes('rays')) { ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.45; G.rays(ctx, f[0], f[1], { n: 18, r0: 200, r1: 900, color: '#FFF2B0', lw: 18, alpha: 0.6, spin: t * 0.3 }); ctx.restore(); }
    if (sh.fx.includes('speedLines')) speedLines(ctx, f[0], f[1], t);
    if (sh.fx.includes('zzz')) T.zzz(ctx, f[0] + 180, f[1] - 200, clamp(lt / 0.3));
    if (sh.fx.includes('notes')) T.notes(ctx, f[0] - 300, f[1] - 260, t, 0.8, 3);
    if (sh.fx.includes('stars')) for (let i = 0; i < 6; i++) { const a = (i / 6) * 2 * PI + t * 2; G.star(ctx, f[0] + Math.cos(a) * 170, f[1] - 160 + Math.sin(a) * 50, 22, { fill: '#FFE38A', rot: t * 3 }); }
    if (sh.fx.includes('vein')) vein(ctx, f[0] + 140, f[1] - 140, t);
    if (sh.fx.includes('hearts')) for (let i = 0; i < 5; i++) { const ph = (lt * 0.6 + i / 5) % 1; ctx.save(); ctx.globalAlpha = 1 - ph; G.text(ctx, '♥', f[0] - 200 + i * 100, f[1] - 150 - ph * 300, { size: 60, color: '#FF5A7A', align: 'center', boil: 0 }); ctx.restore(); }
    if (sh.fx.includes('question')) G.text(ctx, '?', f[0] + 170, f[1] - 170 + Math.sin(t * 6) * 10, { size: 140, fam: 'Bungee', color: '#FFD23F', stroke: INK, strokeW: 14, align: 'center', boil: 0.4 });
    if (sh.fx.includes('exclaim')) { const k = pop(t, sh.at + 0.05, 0.2); ctx.save(); ctx.translate(f[0] + 170, f[1] - 190); ctx.scale(k, k); G.text(ctx, '!', 0, 0, { size: 170, fam: 'Bungee', color: '#FF3A30', stroke: INK, strokeW: 14, align: 'center', boil: 0.4 }); ctx.restore(); }
    if (sh.fx.includes('symbols')) G.text(ctx, '#!?@!', f[0] + 150, f[1] - 180, { size: 74, fam: 'Bungee', color: '#FF3A30', stroke: INK, strokeW: 12, align: 'center', alpha: clamp(lt / 0.15) });
    if (sh.fx.includes('tumbleweed')) { const tw = lt * 260; ctx.save(); ctx.translate(-100 + tw, 1640); ctx.rotate(tw / 60); ctx.strokeStyle = '#8A6A3A'; ctx.lineWidth = 6; for (let i = 0; i < 10; i++) { ctx.beginPath(); ctx.arc(0, 0, 30 + i * 3, i, i + 3); ctx.stroke(); } ctx.restore(); }
  }
  // sound-word stamps live in screen space (not zoomed by the camera), so they always fit the frame
  const STAMPS = S.SHOTS.flatMap((sh) => sh.stamps || []).filter((st) => st.text);
  function stamps(ctx, t) { for (const st of STAMPS) stamp(ctx, st.text, st.x ?? 540, st.y ?? 700, t, st.t, { size: st.size, color: st.color, dur: st.dur }); }

  // ---------- assemble the shot list ----------
  const drawShot = (sh) => (ctx, t) => {
    if (sh.screen || ['tvBack', 'tvScreen', 'tvRemote', 'sofa', 'stand'].includes(sh.scene)) setTV(sh);
    const grey = sh.fx.includes('grey') || sh.motion === 'freeze';
    if (grey) { ctx.save(); ctx.filter = 'grayscale(0.85) contrast(1.1)'; }
    if (sh.fx.includes('burst')) underFX(ctx, t, sh);
    const scene = SCENES[sh.scene] || SCENES.sofa;
    if (sh.motion === 'freeze') scene(ctx, sh.at + 0.3, sh); else scene(ctx, t, sh);
    if (grey) ctx.restore();
    overFX(ctx, t, sh);
  };
  const film = Shots.film(S.SHOTS.map((sh) => ({ at: sh.at, draw: drawShot(sh), in: sh.in || 'cut', cam: camFor(sh) })), { end: S.DURATION });

  // ================= OVERLAYS =================
  const CH = []; { let cur = null; WORDS.forEach((w, i) => { const prev = WORDS[i - 1]; const brk = !cur || cur.w.length >= 3 || /[.,?!…]["”]?$/.test(prev[0]) || w[1] - prev[2] > 0.3; if (brk) { cur = { w: [], a: w[1] }; CH.push(cur); } cur.w.push(w); }); CH.forEach((c, i) => { c.b = CH[i + 1] ? Math.min(CH[i + 1].a, c.w[c.w.length - 1][2] + 0.6) : c.w[c.w.length - 1][2] + 0.5; }); }
  const CAP_Y = 1400, CAP = 88;
  function captions(ctx, t) {
    const c = CH.find((q) => t >= q.a && t < q.b); if (!c) return;
    const words = c.w.map((w) => ({ txt: w[0].replace(/["“”]/g, '').toUpperCase(), raw: norm(w[0]), t: w[1] }));
    const sp = CAP * 0.28;
    const ws = words.map((w) => G.measure(ctx, w.txt, CAP, 'Inter', 800));
    const total = ws.reduce((a, b) => a + b, 0) + sp * (words.length - 1);
    const maxW = G.SAFE.w - 40, k = Math.min(1, maxW / total);
    let x = G.SAFE.x + G.SAFE.w / 2 - (total * k) / 2;
    ctx.save(); ctx.translate(0, CAP_Y);
    words.forEach((w, i) => {
      const on = t >= w.t, cur = on && (i === words.length - 1 || t < words[i + 1].t);
      if (on) {
        const sc = cur ? 1 + 0.22 * Math.max(0, 1 - (t - w.t) / 0.1) : 1;
        const col = PUNCH.has(w.raw) ? '#FF3B30' : cur ? '#FFD23F' : '#FFFFFF';
        ctx.save(); ctx.translate(x + (ws[i] * k) / 2, 0); ctx.scale(k * sc, k * sc); ctx.rotate(cur ? -0.03 : 0);
        G.text(ctx, w.txt, 0, 0, { size: CAP, fam: 'Inter', weight: 800, color: col, stroke: INK, strokeW: 18, align: 'center', boil: 0 });
        ctx.restore();
      }
      x += (ws[i] + sp) * k;
    });
    ctx.restore();
  }
  function pillHUD(ctx, t) {
    const h = S.HUD.filter((x) => t >= x.t).pop(); if (!h) return;
    const hk = clamp((t - h.t) / 0.25), sc = h.t > 0 ? 1 + 0.25 * Math.sin(hk * PI) : 1;
    let x = G.SAFE.x + 20; const y = G.SAFE.y + 18;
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
  function titles(ctx, t) {
    const ti = S.TITLES.find((x) => t >= x[0] && t < x[1]);
    if (ti) { const k = pop(t, ti[0], 0.22); ctx.save(); ctx.translate(W / 2 - 50, 520); ctx.rotate(-0.05 + 0.03 * k); ctx.scale(k, k); fitText(ctx, ti[2], 0, 0, 96, G.SAFE.w - 60, { fam: 'Bungee', color: '#FFD23F', stroke: INK, strokeW: 20, boil: 0.3 }); ctx.restore(); }
    const tm = S.TIMES.find((x) => t >= x[0] && t < x[1]);
    if (tm) { const k = pop(t, tm[0], 0.2) * (1 + 0.04 * Math.sin(t * 8)); ctx.save(); ctx.translate(W / 2 - 50, 400); ctx.rotate(0.04); ctx.scale(k, k); fitText(ctx, tm[2], 0, 0, 104, G.SAFE.w - 60, { fam: 'Bungee', color: '#FF3B30', stroke: '#FFFFFF', strokeW: 18, boil: 0.3 }); fitText(ctx, tm[2], 0, 0, 104, G.SAFE.w - 60, { fam: 'Bungee', color: '#FF3B30', stroke: INK, strokeW: 8, boil: 0.3 }); ctx.restore(); }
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
  const HERO_SCENES = new Set(['sofa', 'stand', 'kitchen', 'bed', 'twoShot', 'void', 'flop', 'desk', 'outside']);
  function phoneCard(ctx, t) {
    const p = PHONES.find((q) => t >= q.t0 && t < q.t1); if (!p) return;
    const k = ease.outBack(clamp((t - p.t0) / 0.3));
    // with the hero on screen the phone is held to the side, smaller, so his acting stays visible
    const sh = S.SHOTS.find((q) => t >= q.at && t < q.end), side = sh && HERO_SCENES.has(sh.scene);
    UI.phone(ctx, side ? W / 2 + 190 : W / 2 - 40, lerp(2600, side ? 960 : 880, k), side ? 900 : 1150, p.screen, t, { rot: (1 - k) * 0.15 + (side ? 0.07 : -0.04), time: p.clock || '9:41', dark: true });
  }
  let buf = null;
  function rewind(ctx, t, r) {
    const s = G.scale || 1, w = Math.round(W * s), h = Math.round(H * s);
    if (!buf || buf.width !== w) buf = G.makeCanvas(w, h);
    const b = buf.getContext('2d'); b.setTransform(s, 0, 0, s, 0, 0); b.clearRect(0, 0, W, H);
    const k = (t - r[0]) / (r[1] - r[0]);
    film(b, Math.max(0, r[0] - 0.05 - ease.inQuad(k) * (r[0] - 0.2)));
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    const bands = 48, bh = H / bands, f = Math.floor(t * 30);
    for (let i = 0; i < bands; i++) { const off = (U.hash(i, f, 7) - 0.5) * 40 + (U.hash(i * 3, f) > 0.9 ? 120 : 0); ctx.drawImage(buf, 0, i * bh * s, w, bh * s, off, i * bh, W, bh); }
    ctx.fillStyle = 'rgba(40,20,80,0.25)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = 0; y < H; y += 6) ctx.fillRect(0, y, W, 2);
    const ty = (t * 2400) % H; ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(0, ty, W, 30);
    G.text(ctx, '◀◀ REWIND', G.SAFE.x + 30, G.SAFE.y + 90, { size: 70, fam: 'Inter', weight: 800, color: '#FFFFFF', boil: 0 });
  }
  function flash(ctx, t) {
    let fl = 0; for (const f of S.FLASH) if (t >= f && t < f + 0.12) fl = Math.max(fl, 0.5 * (1 - (t - f) / 0.12));
    if (fl > 0) { ctx.fillStyle = `rgba(255,255,255,${fl})`; ctx.fillRect(0, 0, W, H); }
  }

  globalThis.CAST = {};
  Studio.film({
    fadeOut: 0,
    draw(ctx, t) {
      const r = S.REWIND.find((q) => t >= q[0] && t < q[1]);
      if (r) { rewind(ctx, t, r); return; }
      film(ctx, t);
      flash(ctx, t);
      pillHUD(ctx, t);
      titles(ctx, t);
      phoneCard(ctx, t);
      stamps(ctx, t);
      captions(ctx, t);
    },
  });
})();
