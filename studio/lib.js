// THE STUDIO CORE: turns the pipeline's resolved timeline (globalThis.SCORE, written by `stages/score.js`)
// into a film. Every shot names a scene, a mood, an action, a camera and effects; each of those is a plugin
// in studio/library/ (bundled into library.js, see library/registry.js). This file holds what they share:
// lip-sync and acting, the hero, the room kits, the camera and the assembly. Pure function of t.
//
// Space: sets draw on a 1080 x 1920 STAGE (W, H here). The camera frames the stage for the film's format
// (FW x FH): 9:16 shows it as designed, 16:9 looks at a landscape window of it, and sets draw their walls
// and floors past the stage edges (X0 .. X0 + XW) so that window never runs out of world.
(function () {
  const U = globalThis.U, G = globalThis.G, S = globalThis.SCORE, T = globalThis.Toon, Wd = globalThis.World, Shots = globalThis.Shots, UI = globalThis.UI, Studio = globalThis.Studio;
  const { clamp, lerp, ease } = U;
  const Lib = globalThis.Lib;
  const FW = G.W, FH = G.H, FMT = Lib.formats[S.FORMAT] || Lib.formatFor(FW, FH);
  const W = 1080, H = 1920, X0 = -FMT.bleed, XW = W + 2 * FMT.bleed, WIDE = FW > FH;
  const PI = Math.PI, INK = T.INK;
  const EP = S.EPISODE;

  G.setStyle('paper', { hatch: false, second: false, amp: 0.32, boilFps: 8, post: { paper: 0.1, grain: 0.03, vignette: 0.22 } });
  // line weights (no doubled 'brush' pass): character outline 6.5, inner details ~4, sets 3.5 in a darker tone of their fill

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


  // ---------- the library: props, moods, actions and motions (studio/library/*) ----------
  const pt = (x, y, hand = 'open', extra) => Object.assign({ h: [x, y], hand }, extra || {});
  // sceneState: what stays true about a place for the whole episode (pipeline/lib/episode.js). Without a
  // sceneState note, the first note an episode writes is the note everywhere (inserts included).
  const SST = EP.sceneState || {};
  const KIT = Object.assign({}, SST.kitchen || {});
  if (!KIT.note) { const q = S.SHOTS.find((x) => x.note); if (q) KIT.note = [].concat(q.note); }
  const E = { U, G, S, T, Wd, Shots, UI, EP, KIT, W, H, FW, FH, FMT, X0, XW, WIDE, PI, INK, clamp, lerp, ease, kf, pop, spring, sstep, talk, vis, talkEnv, blink, norm, PUNCH, pt, withPal, palFor, HERO };
  const PROPS = E.PROPS = Lib.build('prop', E);
  const MOODS = E.MOODS = Lib.build('mood', E);
  const ACTIONS = E.ACTIONS = Lib.build('action', E);
  const MOTIONS = E.MOTIONS = Lib.build('motion', E);

  // held poses get acted in: a small anticipation away from the pose, an overshooting move into it, the
  // right arm a beat behind the left, then a living hold that drifts instead of freezing. Actions that already
  // animate themselves, and a pose carried over from the previous shot, are left alone.
  const PREV = new Map(S.SHOTS.map((s, i) => [s, S.SHOTS[i - 1]]));
  const SELF_ANIM = new Set(['idle', 'hold', 'point_up', 'reach', 'yawn_stretch', 'lean_back', 'eat', 'drink', 'mash', 'type', 'phone']);
  const ASYM = new Set(['cheer', 'shrug', 'hands_head', 'yawn_stretch', 'lean_back']);
  const REST_H = { armL: [-110, -10], armR: [110, -10] };
  function actIn(a, sh, lt, name = sh.action) {
    const prev = PREV.get(sh), carried = prev && prev.action === sh.action && prev.scene === sh.scene && idleOf(prev) === idleOf(sh);
    for (const [k, delay, ph] of [['armL', 0, 0], ['armR', 0.05, 1.9]]) {
      const A = a[k]; if (!A || !A.h || A.prop || A.propFront || A.hand === 'hold') continue;
      let h = A.h.slice(), hand = A.hand;
      if (ASYM.has(name) && k === 'armL') h[1] += 18;
      if (!SELF_ANIM.has(name)) {
        if (!carried) {
          const l = lt - delay, r = REST_H[k];
          // on a hard cut the pose is already mostly there and only settles (an overshoot); after a transition it
          // is acted in from rest with a small anticipation
          const e = !sh.in || sh.in === 'cut' ? lerp(0.75, 1, ease.outBack(clamp(l / 0.2)))
            : l < 0.1 ? -0.12 * sstep(l / 0.1) : lerp(-0.12, 1, ease.outBack(clamp((l - 0.1) / 0.24)));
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

  // "idle" is not one pose: a resting hero picks a variant that fits the mood (hands on hips when smug, in the
  // pocket when sad, scratching his head when unsure...), never the same one twice in a row. A plain idle
  // stays possible (idle: 'plain' on a shot keeps it). Sitting heroes only get variants that work seated.
  const IDLE_SETS = {
    proud: ['hands_hips', 'hand_hip', 'idle'], smug: ['hand_hip', 'hands_hips', 'arms_behind'], happy: ['hand_hip', 'hands_pockets', 'idle'],
    excited: ['hands_hips', 'hand_hip'], angry: ['hands_hips', 'hand_hip'], annoyed: ['hand_hip', 'hands_pockets'],
    nervous: ['rub_neck', 'arms_behind', 'scratch_head'], embarrassed: ['rub_neck', 'arms_behind', 'hands_pockets'],
    suspicious: ['hand_hip', 'scratch_head'], shocked: ['idle', 'hands_pockets'], panic: ['rub_neck', 'scratch_head'],
    sad: ['hands_pockets', 'idle'], crying: ['hands_pockets', 'idle'], tired: ['hands_pockets', 'idle'], sleepy: ['hands_pockets', 'idle'],
    dead: ['hands_pockets', 'idle'], yawning: ['hands_pockets', 'idle'], dreamy: ['arms_behind', 'hands_pockets'],
  };
  const IDLE_ANY = ['hand_hip', 'hands_pockets', 'scratch_head', 'idle', 'arms_behind'];
  const SIT_OK = new Set(['idle', 'scratch_head', 'rub_neck']); // no hands_pockets seated: the pocket front over the lap read as a laptop
  const IDLE_SCENES = new Set(['sofa', 'stand', 'void', 'outside', 'rooftop', 'kitchen']);
  const IDLE = new Map(); { let last = null; S.SHOTS.forEach((q, i) => {
    if (q.action && q.action !== 'idle') { last = null; return; }
    if (q.idle === 'plain' || !IDLE_SCENES.has(q.scene) || q.prop) { IDLE.set(q, 'idle'); last = 'idle'; return; }
    const sit = q.scene === 'sofa' || q.pose === 'sit';
    let opts = (IDLE_SETS[q.mood] || IDLE_ANY).filter((n) => (!sit || SIT_OK.has(n)) && ACTIONS[n]);
    if (!opts.length) opts = ['idle'];
    if (opts.length > 1) opts = opts.filter((n) => n !== last);
    const pick = q.idle && ACTIONS[q.idle] ? q.idle : opts[Math.floor(U.hash(i, 71) * opts.length) % opts.length];
    IDLE.set(q, pick); last = pick;
  }); }
  const seated = (sh) => sh.scene === 'sofa' || sh.pose === 'sit';
  // hands in the pocket only standing: seated, the pocket front over the lap read as a laptop, so the hands rest instead
  const idleOf = (sh) => (sh.action && sh.action !== 'idle' ? (sh.action === 'hands_pockets' && seated(sh) ? 'idle' : sh.action) : IDLE.get(sh) || 'idle');
  E.idleOf = idleOf;

  // 3/4 turns, when the shot does not set one: toward the phone card or the room's centre, otherwise a gentle
  // left/right that alternates between neighbouring shots of the same scene (a cut reads as a cut). Frontal
  // stays common; close-ups turn less; the eyes come back to the viewer while he talks.
  const TURNABLE = new Set(['sofa', 'stand', 'void', 'outside', 'rooftop', 'kitchen']);
  const AUTO_TURN = new Map(); { let prevScene = null, prevTurn = 0; S.SHOTS.forEach((q, i) => {
    if (q.turn != null || !TURNABLE.has(q.scene)) { prevScene = q.scene; prevTurn = q.turn || 0; return; }
    const mag = q.cam === 'face' ? 0.2 : q.cam === 'close' ? 0.28 : 0.4;
    let tn;
    if (q.phone) tn = mag; // the card slides in on the right: he turns to it
    else if (q.scene === 'kitchen') tn = -mag; // the fridge is on his left
    else {
      const r = U.hash(i, 53), want = r < 0.34 ? 0 : r < 0.67 ? 1 : -1;
      tn = want * mag;
      if (q.scene === prevScene && Math.sign(tn) === Math.sign(prevTurn) && Math.abs(tn - prevTurn) < 0.1) tn = prevTurn ? -Math.sign(prevTurn) * mag : mag;
    }
    AUTO_TURN.set(q, +tn.toFixed(2)); prevScene = q.scene; prevTurn = tn;
  }); }

  // reach / point are drawn with the right arm out to screen right; a target on the left (the kitchen's
  // fridge, or targetSide: "left") mirrors the gesture to the left arm and the left arm rests
  const mirrorArm = (A) => Object.assign({}, A, { h: [-A.h[0], A.h[1]], fa: A.fa != null ? PI - A.fa : A.fa, smear: A.smear ? [-A.smear[0], A.smear[1]] : A.smear });
  function aimLeft(a) {
    if (!a.armR || !a.armR.h) return;
    const L = a.armL; a.armL = mirrorArm(a.armR);
    a.armR = L && L.h ? mirrorArm(L) : pt(110, -10);
    if (a.lean) a.lean = -a.lean;
  }
  // a full pose for the hero in a shot
  function heroPose(sh, base, u) {
    const lt = Math.max(0, u - sh.at); // never pose from before the shot began (no false smear on the first frame)
    const m = MOODS[sh.mood] || MOODS.neutral;
    const act = idleOf(sh);
    const a = actIn((ACTIONS[act] || ACTIONS.idle)(sh, lt), sh, lt, act);
    const mo = (MOTIONS[sh.motion] || MOTIONS.none)(lt);
    if (sh.targetSide === 'left' && (act === 'reach' || act === 'point')) aimLeft(a);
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
    if (sh.turn != null) p.turn = sh.turn;
    else if (AUTO_TURN.has(sh)) {
      // a standing hero off centre turns toward the middle of the room
      const sd = STAND_SIDE.get(sh) || 0, tn = sd ? -sd * Math.abs(AUTO_TURN.get(sh) || 0.3) : AUTO_TURN.get(sh);
      p.turn = tn;
      if (tn && !a.look && !m.look && !m.dart) p.look = [-tn * 0.32, (p.look || [0, 0])[1]]; // eyes back to camera
    }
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
    for (const a of ['armL', 'armR']) if (p[a] && q[a] && p[a].h && q[a].h && !p[a].noSmear) { const d = Math.hypot(p[a].h[0] - q[a].h[0], p[a].h[1] - q[a].h[1]); if (d > 100) p[a] = Object.assign({}, p[a], { smear: q[a].h }); } // only genuinely fast moves smear
    withPal(cast || HERO, () => T.guy(ctx, p));
    return p;
  }
  const label = (txt, col = '#7E5A8A') => (c) => { c.save(); c.translate(0, -186 - 104 - 155); const w = Math.max(160, txt.length * 26 + 50); G.rrect(c, -w / 2, -22, w, 46, 20, { fill: col, lw: 6, seed: 1340, stroke: INK }); G.text(c, txt, 0, 14, { size: 30, fam: 'Bungee', color: '#FFF', align: 'center', boil: 0 }); c.restore(); };

  // ================= ROOM KITS (shared by the sets) =================
  const MODE = (sh) => sh.time || 'evening';
  const skyOf = (m) => (m === 'day' ? 'morning' : m);
  const lightOf = (m) => (m === 'day' ? null : m);
  const HIP = [540, 1185];
  function sofaRoom(ctx, t, sh, chars) {
    const mode = MODE(sh);
    Wd.livingFront(ctx, t, mode === 'day' ? 'evening' : mode, { sky: skyOf(mode) });
    G.rrect(ctx, 70, 1170, 940, 210, 40, { fill: '#344D5E', lw: 4, stroke: G.tint('#344D5E', -0.62), seed: 850, amp: 0.7 });
    G.rrect(ctx, 110, 1130 + (sh._cushion || 0), 860, 80, 34, { fill: '#557489', lw: 4, stroke: G.tint('#557489', -0.62), seed: 851, amp: 0.7 });
    catOnSofa(ctx, t, sh);
    chars();
    for (const sd of [0, 1]) G.rrect(ctx, sd ? 920 : 30, 1000, 130, 380, 50, { fill: '#344D5E', lw: 4, stroke: G.tint('#344D5E', -0.62), seed: 852 + sd, amp: 0.7 });
    G.ellipse(ctx, 540, 1720, 500, 120, { fill: '#CDD3C7', lw: 4, stroke: G.tint('#CDD3C7', -0.62), seed: 855, amp: 0.7 });
    if (sh._table !== false) Wd.coffeeTable(ctx, 200, 1560, 680, sh.snacks ?? 1, 860);
    const lm = lightOf(mode);
    if (lm) Wd.light(ctx, lm, { x: 540, y: 860, r: 1200, tv: lm !== 'dawn' ? Wd.tvLight(t) : null });
    if (lm && lm !== 'dawn') catOnSofa(ctx, t, sh, '#9FC4FF'); // the cat again over the dark, in the TV's cold light
  }
  const CAT = {
    asleep: { eyes: 'closed', zzz: 1 },
    judging: { eyes: 'open', lid: 0.55, mouth: 'flat', look: [0.15, 0] },
    watching: { eyes: 'open', lid: 0.2, look: [0.8, -0.2] },
    shocked: { eyes: 'wide', mouth: 'o', look: [0, -1] },
    facepalm: { eyes: 'open', lid: 0.5, paw: 'face', mouth: 'flat' },
  };
  function catOnSofa(ctx, t, sh, rim) {
    if (!sh.cat || sh.cat === 'none') return;
    const c = Object.assign({ x: 250, y: 1180, s: 0.62, lid: 0.45, eyes: 'closed', mouth: 'w' }, CAT[sh.cat] || {});
    if (sh.cat === 'shocked') c.y -= 220 * Math.max(0, Math.sin(clamp((t - sh.at) / 0.45) * PI));
    if (sh.cat === 'facepalm') { const k = (t - sh.at - 0.2) / 0.22; if (k <= 0) c.paw = null; c.pawK = ease.outBack(clamp(k)); }
    if (rim) nightCat(ctx, c, rim, 0.7); else T.cat(ctx, c);
  }
  // the cat as a light layer next to the hero (shot.companion: "cat" or { who: "cat", pose }): stands on the
  // place the set chooses (the kitchen: on top of the fridge), watching him unless a pose says otherwise
  function companion(ctx, t, sh, o) {
    const c0 = sh.companion; if (!c0) return;
    const c = typeof c0 === 'string' ? { who: c0 } : c0;
    if (c.who !== 'cat') return;
    const k = clamp((t - sh.at) / 0.3); // a small hop into place
    const q = Object.assign({ x: o.x, y: o.y - Math.sin(k * PI) * 30, s: o.s, lid: 0.3, eyes: 'open', mouth: 'w' }, CAT[c.pose || 'watching'] || {});
    if (!c.pose && o.look) q.look = o.look;
    if (o.rim) nightCat(ctx, q, o.rim); else T.cat(ctx, q);
  }
  // a cat drawn over a night light layer: a soft cold glow behind her, then her a little dimmed (not pasted on)
  function nightCat(ctx, q, rim, alpha = 1) {
    ctx.save(); ctx.globalAlpha *= alpha;
    const r = 260 * (q.s || 1), g = ctx.createRadialGradient(q.x, q.y - r * 0.55, r * 0.1, q.x, q.y - r * 0.55, r);
    g.addColorStop(0, rim + '55'); g.addColorStop(1, rim + '00');
    ctx.fillStyle = g; ctx.fillRect(q.x - r, q.y - r * 1.55, 2 * r, 2 * r);
    ctx.filter = 'brightness(0.86) saturate(0.85)'; T.cat(ctx, q);
    ctx.restore();
  }
  // TV content for this shot
  function setTV(sh) {
    const sc = sh.screen || {};
    Wd.TV = Object.assign({}, BASE_TV, EP.tv || {}, sc.texts || {});
    // the episode number on the TV follows the EPISODES pill of the HUD at this shot, unless the shot sets one
    const hudEp = (() => { const h = S.HUD.filter((x) => x.t <= sh.at + 0.01).pop(); const it = h && h.items.find((i) => /EPISODE/i.test(i.label)); const n = it && parseInt(String(it.value).replace(/\D/g, ''), 10); return n > 0 ? n : null; })();
    const st = sc.state || 'show', ep = sc.episode || hudEp || 1;
    Wd.tvAt = (t) => [st, Math.max(0, t - sh.at), ep, sc.pressAt != null ? sc.pressAt : 1.2];
  }
  const BASE_TV = Object.assign({}, Wd.TV);

  // consecutive standing shots alternate left and right of centre with a slight lean, so a cut reads as a cut
  // a shot whose right hand or prop reaches out (or a close-up) never takes the right side: it would leave the frame
  const REACH_R = new Set(['thumbs_up', 'hold', 'point', 'wave', 'fist_shake', 'reach', 'cheer']);
  const STAND_SIDE = new Map(); { let n = 0, last = null; for (const q of S.SHOTS) { if (q.scene === 'stand' || q.scene === 'void') { n = last === q.scene ? n + 1 : 0; let sd = n % 2 ? 1 : n ? -1 : 0; if (sd > 0 && (REACH_R.has(q.action) || q.cam === 'close' || q.cam === 'face')) sd = -1; STAND_SIDE.set(q, sd); } last = q.scene; } }
  const standBase = (sh, y, s) => { const sd = STAND_SIDE.get(sh) || 0; return { x: 540 + sd * 80, y, s, pose: 'stand', lean: -sd * 0.03 }; };
  function bedroomBase(ctx, t, sh) {
    const mode = MODE(sh);
    Wd.bedroom(ctx, t, skyOf(mode));
    if (sh.curtains !== false) {
      if (mode === 'day') { ctx.fillStyle = '#E8CFA6'; ctx.fillRect(570, 270, 90, 440); ctx.fillRect(950, 270, 90, 440); } // drawn back in daylight
      else { ctx.fillStyle = '#5A3E6E'; ctx.fillRect(600, 270, 200, 440); ctx.fillRect(810, 270, 200, 440); }
    }
    Wd.bedHead(ctx); Wd.pillow(ctx);
  }
  function branchSky(ctx, t, mode, o = {}) {
    // o.low: a taller sky, so its skyline sits below the frame (the close-up on one bird shows no building blocks)
    if (o.low) Wd.sky(ctx, X0, -300, XW, H + 1700, mode, t); else Wd.sky(ctx, X0, 0, XW, H, mode, t);
    if (X0) G.limb(ctx, [[X0 - 40, 1150], [-200, 1200], [-30, 1180]], { color: '#6B4A32', lw: 54, outline: 7, seed: 1404 }), G.limb(ctx, [[1100, 1100], [1300, 1060], [X0 + XW + 40, 1120]], { color: '#6B4A32', lw: 54, outline: 7, seed: 1405 });
    G.limb(ctx, [[-40, 1180], [400, 1130], [760, 1170], [1120, 1100]], { color: '#6B4A32', lw: 54, outline: 7, seed: 1400 });
    G.limb(ctx, [[560, 1150], [700, 1020], [780, 960]], { color: '#6B4A32', lw: 26, outline: 6, seed: 1401 });
    for (let i = 0; i < 6; i++) G.ellipse(ctx, 160 + i * 170, 1120 - (i % 2) * 50, 50, 24, { fill: '#5FAF6A', lw: 5, seed: 1402 + i, stroke: INK });
  }
  // abstract background (burst / flat) with the hero standing: for big reactions, imagined scenes, "me inside"
  function burstBG(ctx, t, cols = ['#FFD23A', '#FF8A3A'], cx = W / 2, cy = 820) {
    ctx.fillStyle = cols[1]; ctx.fillRect(X0, 0, XW, H);
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(t * 0.25);
    for (let i = 0; i < 20; i++) { if (i % 2) continue; ctx.fillStyle = cols[0]; const a0 = (i / 20) * 2 * PI, a1 = ((i + 1) / 20) * 2 * PI; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a0) * 2400, Math.sin(a0) * 2400); ctx.lineTo(Math.cos(a1) * 2400, Math.sin(a1) * 2400); ctx.fill(); }
    ctx.restore();
  }
  const BG = { yellow: ['#FFE38A', '#FFC23A'], red: ['#FF6A5A', '#E6402E'], blue: ['#4A5CA0', '#34457E'], pink: ['#FF9FC0', '#F07AA0'], green: ['#8FD68A', '#62B86A'], purple: ['#8E6ABF', '#6E4E9E'], dark: ['#2A2440', '#1A1628'] };

  // ---------- text helpers ----------
  function stamp(ctx, txt, x, y, t, t0, o = {}) {
    // a stamp belongs to its shot: it never hangs over the next one after the cut (o.until = the shot's end)
    const dur = Math.max(0.12, Math.min(o.dur || 0.7, (o.until ?? Infinity) - t0));
    if (t < t0 || t > t0 + dur || t >= (o.until ?? Infinity)) return;
    const k = pop(t, t0, 0.14), out = clamp((t - t0 - dur + 0.15) / 0.15);
    // the whole word fits the frame, not just its centre: measure it (with its outline, the pop and the fade-out
    // growth) and keep the box 40 px inside both edges
    const size = o.size || 120, maxW = FW - 160, rot = o.rot ?? -0.12;
    const w = Math.min(maxW, G.measure(ctx, txt, size, 'Bungee', 800)) + 32; // fitText shrinks it to maxW; + the outline
    const half = (w / 2) * 1.3 * Math.cos(rot) + size * 0.5 * Math.abs(Math.sin(rot)); // × the fade-out growth, + the tilt
    x = half < FW / 2 - 40 ? clamp(x, 40 + half, FW - 40 - half) : FW / 2;
    ctx.save(); ctx.translate(x, y); ctx.rotate(o.rot ?? -0.12); ctx.scale(k * (1 + out * 0.3), k * (1 + out * 0.3)); ctx.globalAlpha *= 1 - out;
    // pale stamps (white SIGH on a dark room) get a heavier outline and a drop shadow so they read
    const pale = luma(o.color || '#FFD23A') > 0.75;
    if (pale) { ctx.save(); ctx.translate(6, 8); fitText(ctx, txt, 0, 0, size, maxW, { fam: 'Bungee', color: 'rgba(0,0,0,0.55)', stroke: 'rgba(0,0,0,0.55)', strokeW: 24, boil: 0.5 }); ctx.restore(); }
    fitText(ctx, txt, 0, 0, size, maxW, { fam: 'Bungee', color: o.color || '#FFD23A', stroke: INK, strokeW: pale ? 24 : 16, boil: 0.5 });
    ctx.restore();
  }
  // relative luminance of a #rgb / #rrggbb colour (0 black … 1 white); anything else counts as mid-grey
  function luma(c) {
    const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(c)); if (!m) return 0.5;
    const h = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1];
    const [r, g, b] = [0, 2, 4].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  function fitText(ctx, txt, x, y, size, maxW, o) {
    const w = G.measure(ctx, txt, size, o.fam || 'Inter', o.weight || 800);
    const k = Math.min(1, maxW / Math.max(1, w));
    ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
    G.text(ctx, txt, 0, 0, Object.assign({ size, align: 'center', boil: 0 }, o));
    ctx.restore();
  }

  // ================= SETS (studio/library/sets/*) =================
  Object.assign(E, { MODE, skyOf, lightOf, HIP, sofaRoom, CAT, bedroomBase, branchSky, burstBG, BG, standBase, label, fitText, stamp, guy, heroPose, setTV, companion });
  const SCENES = Lib.build('set', E);
  const SETM = Object.fromEntries(Lib.list('set').map((e) => [e.name, e.manifest]));
  const FACE = Object.fromEntries(Object.entries(SETM).map(([k, m]) => [k, (m.anchors && m.anchors.face) || [540, 960]]));
  const TV_SCENES = new Set(Object.keys(SETM).filter((k) => SETM[k].tv));
  E.HERO_SCENES = new Set(Object.keys(SETM).filter((k) => (SETM[k].tags || []).includes('hero')));

  // ---------- cameras: frame the stage for the format ----------
  const ZOOM = { face: 1.5, close: 2.2, medium: 1.18, wide: 1.0 };
  // a shot's zoom: its kind of shot, unless the set's manifest overrides it (cam.zoom: { close: 1.2, '*': 1.0 })
  function zoomFor(sh) {
    const kind = sh.cam || 'medium', m = (SETM[sh.scene] || {}).cam;
    let z = ZOOM[kind] || ZOOM[kind.replace(/_.*/, '')] || 1.15;
    if (m && m.zoom) z = m.zoom[kind] != null ? m.zoom[kind] : m.zoom['*'] != null ? m.zoom['*'] : z;
    return z;
  }
  // where the camera looks, in stage coords, as an offset for Shots.cam (which zooms about the frame centre).
  // A zoom z shows FW/z x FH/z of the stage, so characters are the same size on screen in every format.
  // a set may ask to keep a prop in frame when a shot uses it: manifest cam.keep { bedClock: [x0, y0, x1, y1] }.
  // The shot then zooms in no further than fits the face and that box together.
  function keepBox(sh, f) {
    const keep = ((SETM[sh.scene] || {}).cam || {}).keep; if (!keep) return null;
    const boxes = Object.entries(keep).filter(([k]) => sh[k] != null && sh[k] !== false).map(([, b]) => b);
    if (!boxes.length) return null;
    const B = [f[0] - 190, f[1] - 230, f[0] + 190, f[1] + 200];
    for (const b of boxes) { B[0] = Math.min(B[0], b[0]); B[1] = Math.min(B[1], b[1]); B[2] = Math.max(B[2], b[2]); B[3] = Math.max(B[3], b[3]); }
    return B;
  }
  // where the camera looks (stage coords, as an offset for Shots.cam, which zooms about the frame centre) and
  // the zoom it ends up with. A zoom z shows FW/z x FH/z of the stage, so characters are the same size on
  // screen in every format. The window is always kept inside the stage and its bleed: no black edges.
  function aim(sh, z) {
    const f = ((SETM[sh.scene] || {}).anchors || {})[sh.pose] || FACE[sh.scene] || [540, 960], m = (SETM[sh.scene] || {}).cam || {}, lock = m.lockY != null;
    const B = z > 1 ? keepBox(sh, f) : null;
    if (B) z = Math.max(1, Math.min(z, FW / (B[2] - B[0] + 60), FH / (B[3] - B[1] + 60)));
    const ww = FW / z, wh = FH / z;
    let cx, cy;
    if (!WIDE) { // portrait: the stage as designed (wide = the whole stage), close shots centre on the face
      // a phone card on screen: the hero moves left so the card has the right side (split focus)
      const split = sh.phone && E.HERO_SCENES.has(sh.scene) ? (sh.scene === 'bed' ? 165 : 120) / z : 0; // bed: the card must clear his eye
      if (z <= 1.0 && !split) return [0, lock ? clamp(m.lockY, wh / 2, H - wh / 2) - FH / 2 : 0, z]; // never above the stage
      cx = (z <= 1.0 ? 540 : f[0]) + split;
      if (z <= 1.0) cy = lock ? m.lockY : H / 2; else cy = lock ? m.lockY : f[1] + (z > 1.3 ? 40 : 0);
    } else { // landscape: a window around the face (a little headroom)
      cx = z <= 1.0 ? (m.wideX != null ? m.wideX : 540) : f[0];
      cy = lock ? m.lockY : f[1] + wh * (z <= 1.0 ? 0.1 : 0.06);
    }
    if (B) { cx = clamp(cx, B[2] + 30 - ww / 2, B[0] - 30 + ww / 2); cy = clamp(cy, B[3] + 30 - wh / 2, B[1] - 30 + wh / 2); }
    cx = ww >= XW ? X0 + XW / 2 : clamp(cx, X0 + ww / 2, X0 + XW - ww / 2);
    cy = wh >= H ? H / 2 : clamp(cy, wh / 2, H - wh / 2);
    return [cx - FW / 2, cy - FH / 2, z];
  }
  const DRIFT = new Map(); { let d = 1; for (const q of S.SHOTS) if (q.camMove === 'drift') { DRIFT.set(q, d); d = -d; } }
  function camFor(sh) {
    // landscape frames are short: the same push-in would crop heads, so zooms are gentler there
    const z0 = zoomFor(sh), [ax, ay, z] = aim(sh, WIDE && z0 > 1 ? 1 + (z0 - 1) * 0.6 : z0);
    const dur = Math.max(0.3, sh.end - sh.at);
    return (s) => {
      const u = clamp((s.t - sh.at) / dur);
      let zz = z;
      if (sh.camMove === 'push' || (sh.camMove == null && z > 1)) zz = z * lerp(1, 1.07, ease.inOutQuad(u));
      if (sh.camMove === 'pull') zz = z * lerp(1.12, 1, ease.outCubic(u));
      if (sh.camMove === 'crash') zz = z * lerp(1, 1.1, ease.outBack(clamp((s.t - sh.at) / 0.18))); // a snap push-in that lands and holds
      // open: the first frame eases out from 16 % closer to the set framing (overlays are drawn over the camera,
      // so the title and the HUD are never cropped); then the usual slow push
      if (sh.camMove === 'open') { const k = ease.outCubic(clamp((s.t - sh.at) / 0.6)); zz = z * (1 + 0.16 * (1 - k)) * (z > 1 ? lerp(1, 1.05, ease.inOutQuad(u)) : 1); }
      const cam = { x: ax, y: ay, zoom: zz, rot: sh.camMove === 'dutch' ? -0.1 : 0 };
      // drift: a slow sideways glide with a slight push, its direction alternating from shot to shot
      if (sh.camMove === 'drift') { const d = DRIFT.get(sh) || 1; cam.zoom = z * lerp(1.03, 1.06, ease.inOutQuad(u)); cam.x += d * lerp(-1, 1, ease.inOutQuad(u)) * 26 / cam.zoom; }
      // punch-in on a punch word: +3 %, eased in over ~10 frames so it peaks on the word, settles in ~0.65 s, no shake
      for (const p of sh.punchIns || []) { const d = s.t - p + 0.25; if (d >= 0 && d < 1.0) cam.zoom *= 1 + 0.03 * (d < 0.34 ? ease.inOutQuad(d / 0.34) : 1 - ease.inOutQuad(Math.min(1, (d - 0.34) / 0.65))); }
      if (sh.camMove === 'handheld' || sh.fx.includes('handheld')) { const hh = Shots.handheld(10)(s); cam.x += hh.x || 0; cam.y += hh.y || 0; }
      for (const st of sh.stamps) if (st.hit) { const k = Shots.shake(24, st.t, 7)(s); cam.x += (k.x || 0); cam.y += (k.y || 0); }
      if (sh.fx.includes('shake')) { const k = Shots.shake(26, sh.at + 0.05, 6)(s); cam.x += (k.x || 0); cam.y += (k.y || 0); }
      return cam;
    };
  }

  // ---------- effects (studio/library/fx/*) ----------
  const FX = Lib.build('fx', E), FXL = Lib.list('fx');
  const UNDER = FXL.filter((e) => e.manifest.layer === 'under' && FX[e.name]).map((e) => e.name);
  const OVER = FXL.filter((e) => e.manifest.layer === 'over' && FX[e.name]).map((e) => e.name);
  function underFX(ctx, t, sh) { const f = FACE[sh.scene] || [540, 900]; for (const n of UNDER) if (sh.fx.includes(n)) FX[n](ctx, t, sh, f, t - sh.at); }
  // effects over a head (! ? vein zzz…) go on the head of whoever feels it: a set with two characters
  // lists one anchor per character (anchors.fx) and the shot picks one with fxOn (default: who speaks)
  function fxFace(sh) {
    const fx = ((SETM[sh.scene] || {}).anchors || {}).fx;
    if (!fx) return FACE[sh.scene] || [540, 900];
    const who = sh.fxOn || (sh.speaker === 'other' ? 'other' : 'hero');
    const key = (sh.interaction === 'hug' && fx[who + 'Hug']) ? who + 'Hug' : who;
    return fx[key] || fx.hero;
  }
  function overFX(ctx, t, sh) { const f = fxFace(sh); for (const n of OVER) if (sh.fx.includes(n)) FX[n](ctx, t, sh, f, t - sh.at); }

  // ---------- assemble the shot list ----------
  const drawShot = (sh) => (ctx, t) => {
    if (sh.screen || TV_SCENES.has(sh.scene)) setTV(sh);
    const grey = sh.fx.includes('grey') || sh.motion === 'freeze';
    if (grey) { ctx.save(); ctx.filter = 'grayscale(0.85) contrast(1.1)'; }
    underFX(ctx, t, sh);
    const scene = SCENES[sh.scene] || SCENES.sofa;
    if (sh.motion === 'freeze') scene(ctx, sh.at + 0.3, sh); else scene(ctx, t, sh);
    if (grey) ctx.restore();
    overFX(ctx, t, sh);
  };
  const film = Shots.film(S.SHOTS.map((sh) => ({ at: sh.at, draw: drawShot(sh), in: sh.in || 'cut', cam: camFor(sh) })), { end: S.DURATION });

  // ================= OVERLAYS (studio/library/overlays/*) =================
  const OVL = Lib.build('overlay', E), OVN = Lib.list('overlay').map((e) => e.name).filter((n) => OVL[n]);

  let buf = null;
  function rewind(ctx, t, r) {
    const s = G.scale || 1, w = Math.round(FW * s), h = Math.round(FH * s);
    if (!buf || buf.width !== w) buf = G.makeCanvas(w, h);
    const b = buf.getContext('2d'); b.setTransform(s, 0, 0, s, 0, 0); b.clearRect(0, 0, FW, FH);
    const k = (t - r[0]) / (r[1] - r[0]);
    film(b, Math.max(0, r[0] - 0.05 - ease.inQuad(k) * (r[0] - 0.2)));
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, FW, FH);
    const bands = 48, bh = FH / bands, f = Math.floor(t * 30);
    for (let i = 0; i < bands; i++) { const off = (U.hash(i, f, 7) - 0.5) * 40 + (U.hash(i * 3, f) > 0.9 ? 120 : 0); ctx.drawImage(buf, 0, i * bh * s, w, bh * s, off, i * bh, FW, bh); }
    ctx.fillStyle = 'rgba(40,20,80,0.25)'; ctx.fillRect(0, 0, FW, FH);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = 0; y < FH; y += 6) ctx.fillRect(0, y, FW, 2);
    const ty = (t * 2400) % FH; ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(0, ty, FW, 30);
    G.text(ctx, '◀◀ REWIND', G.SAFE.x + 30, G.SAFE.y + 90, { size: 70, fam: 'Inter', weight: 800, color: '#FFFFFF', boil: 0 });
  }

  globalThis.CAST = {};
  Studio.film({
    fadeOut: 0,
    draw(ctx, t) {
      const r = S.REWIND.find((q) => t >= q[0] && t < q[1]);
      if (r) { rewind(ctx, t, r); return; }
      film(ctx, t);
      for (const n of OVN) OVL[n](ctx, t);
    },
  });
})();
