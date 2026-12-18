// Rubber-hose cartoon cast: the narrator ("Guy"), his grey tabby cat and the birds. Colours swap per episode (lib.js withPal).
// Every function is a pure function of its arguments (no state). Local units: Guy's origin = hips (sit) or feet (stand).
(function () {
  const U = globalThis.U, G = globalThis.G;
  const { clamp, lerp } = U;
  const T = {};
  const INK = '#1d1a22';
  const P = T.PAL = {
    hoodie: '#E9A92B', hoodieD: '#C78716', hoodieL: '#F6C65A', hair: '#5A3A24', hairL: '#7A5235', skin: '#F2C4A0', skinD: '#DDA07C',
    jog: '#5D6470', jogD: '#474D58', sock: '#FFFFFF', shoe: '#F1ECE2', shoeD: '#C9C2B4', mouth: '#5B1E24', tongue: '#E86A78',
    blush: '#F08A8A', tear: '#7CC8F2', cat: '#8B909C', catD: '#666B78', catL: '#C3C7D0', catEye: '#CFE36A',
  };
  T.INK = INK;
  // cel shading: the part of a shape NOT covered by a copy nudged toward the light (top-left) gets a shadow tone
  const shadeIn = (ctx, pts, dx = 26, dy = 22, col = 'rgba(120,50,40,0.20)') => {
    if (!pts || !pts.length) return;
    ctx.save(); ctx.beginPath(); G.path(ctx, pts, true); ctx.clip();
    ctx.beginPath(); ctx.rect(-3000, -3000, 6000, 6000);
    G.path(ctx, pts.map(([x, y]) => [x - dx, y - dy]), true);
    ctx.fillStyle = col; ctx.fill('evenodd'); ctx.restore();
  };
  const outline = (ctx, pts, lw = LW) => { ctx.save(); ctx.beginPath(); G.path(ctx, pts, true); ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.stroke(); ctx.restore(); };
  const shine = (ctx, x, y, rx, ry, a = 0.35) => { ctx.save(); ctx.globalAlpha *= a; ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, -0.5, 0, Math.PI * 2); ctx.fill(); ctx.restore(); };
  T.shadeIn = shadeIn; T.outline = outline;
  // smooth a few control points into a dense curve (3 pts: a curve THROUGH the middle point; more: Catmull-Rom)
  const smoothPts = (pts, n = 18) => {
    if (pts.length === 2) { const o = []; for (let i = 0; i <= n; i++) { const k = i / n; o.push([pts[0][0] + (pts[1][0] - pts[0][0]) * k, pts[0][1] + (pts[1][1] - pts[0][1]) * k]); } return o; }
    if (pts.length === 3) { const [a, m, b] = pts; const c = [2 * m[0] - (a[0] + b[0]) / 2, 2 * m[1] - (a[1] + b[1]) / 2]; return bez(a, c, b, n); }
    const o = [], P2 = [pts[0], ...pts, pts[pts.length - 1]];
    for (let i = 1; i < P2.length - 2; i++) for (let k = 0; k < 6; k++) {
      const t = k / 6, t2 = t * t, t3 = t2 * t, [p0, p1, q2, p3] = [P2[i - 1], P2[i], P2[i + 1], P2[i + 2]];
      o.push([0, 1].map((j) => 0.5 * (2 * p1[j] + (-p0[j] + q2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * q2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * q2[j] + p3[j]) * t3)));
    }
    o.push(pts[pts.length - 1]); return o;
  };
  // brush ink: a stroke that swells in the middle and tapers to points at both ends
  const taper = (ctx, pts, { lw = 6, color = INK, alpha = 1 } = {}) => {
    if (!pts || pts.length < 2 || lw < 0.5) return;
    const c = smoothPts(pts), n = c.length, L = [], Rr = [];
    for (let i = 0; i < n; i++) {
      const a = c[Math.max(0, i - 1)], b = c[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
      const k = i / (n - 1), w = lw * (0.28 + 0.9 * Math.pow(Math.sin(Math.PI * k), 0.6)) / 2;
      L.push([c[i][0] - (dy / d) * w, c[i][1] + (dx / d) * w]); Rr.push([c[i][0] + (dy / d) * w, c[i][1] - (dx / d) * w]);
    }
    ctx.save(); ctx.globalAlpha *= alpha; ctx.fillStyle = color; ctx.beginPath();
    L.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); for (let i = n - 1; i >= 0; i--) ctx.lineTo(Rr[i][0], Rr[i][1]);
    ctx.closePath(); ctx.fill(); ctx.restore();
  };
  T.taper = taper;
  const LW = 6.5; // outer silhouette; inner details use ~4 (DETAIL)
  const DETAIL = 4;
  const o7 = (fill, seed, extra) => Object.assign({ fill, lw: LW, seed, stroke: INK, amp: 0.9 }, extra || {});

  // quadratic bezier sampled into points (rubber-hose limbs)
  const bez = (a, c, b, n = 10) => { const pts = []; for (let i = 0; i <= n; i++) { const k = i / n, q = 1 - k; pts.push([q * q * a[0] + 2 * q * k * c[0] + k * k * b[0], q * q * a[1] + 2 * q * k * c[1] + k * k * b[1]]); } return pts; };
  T.bez = bez;
  // a limb that tapers from w0 (root) to w1 (tip): one closed outline, so it gets the weighted brush line
  const tube = (ctx, pts, w0, w1, fill, seed) => {
    const n = pts.length, L = [], Rr = [];
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
      const w = (w0 + (w1 - w0) * (i / (n - 1))) / 2 * (1 + 0.06 * Math.sin(Math.PI * i / (n - 1)));
      L.push([pts[i][0] - (dy / d) * w, pts[i][1] + (dx / d) * w]); Rr.push([pts[i][0] + (dy / d) * w, pts[i][1] - (dx / d) * w]);
    }
    const cap = (c, from, r, dir) => { const o = []; const a0 = Math.atan2(from[1] - c[1], from[0] - c[0]); for (let k = 1; k < 8; k++) { const a = a0 + dir * Math.PI * k / 8; o.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]); } return o; };
    const poly = [...L, ...cap(pts[n - 1], L[n - 1], w1 / 2, -1), ...Rr.slice().reverse(), ...cap(pts[0], Rr[0], w0 / 2, -1)];
    return G.shape(ctx, poly, { fill, lw: LW, seed, stroke: INK, amp: 0.25 });
  };
  T.tube = tube;
  const hose = (A, B, bend, len) => { // control point bent sideways
    const mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2, dx = B[0] - A[0], dy = B[1] - A[1], d = Math.hypot(dx, dy) || 1;
    const k = bend * (len != null ? len : Math.max(30, 150 - d * 0.35));
    return [mx - (dy / d) * k, my + (dx / d) * k];
  };

  // ---------- hands ----------
  // ang = direction out of the wrist; shape: open | fist | one (index up) | point | thumb | wave | hold | heart
  // sd: which hand (-1 left, 1 right): the thumb sits on the inner side, the index finger next to it at the
  // edge of the fist (never in the middle: a lone centred finger reads as the rude one)
  T.hand = (ctx, x, y, ang, shape = 'open', seed = 1, skin = P.skin, fingerAng, sd = 1) => {
    ctx.save(); ctx.translate(x, y);
    const fa = fingerAng != null ? fingerAng : ang, s = -sd;
    const finger = (a, len, w = 13, ox = 0, oy = 0) => { ctx.save(); ctx.translate(ox, oy); ctx.rotate(a); G.rrect(ctx, -w, -w, len + w, 2 * w, w, o7(skin, seed + 7, { lw: 6 })); ctx.restore(); };
    const off = (a, d) => [-Math.sin(a) * d * s, Math.cos(a) * d * s]; // sideways from the direction a, toward the thumb
    if (shape === 'one' || shape === 'point') {
      const [ox, oy] = off(fa, 13), [tx, ty] = off(fa, 24);
      finger(fa, shape === 'one' ? 50 : 54, 12, ox, oy); // index finger, at the thumb-side edge
      finger(fa + s * 1.25, 26, 11, tx * 0.6, ty * 0.6); // thumb tucked alongside
    }
    if (shape === 'flat') { // fingers together and straight like a mitten, the thumb alongside
      const [tx, ty] = off(fa, 16); finger(fa + s * 0.55, 30, 11, tx * 0.5, ty * 0.5);
      ctx.save(); ctx.rotate(fa); G.rrect(ctx, -8, -18, 76, 36, 17, o7(skin, seed + 7, { lw: 6 }));
      for (let k = 1; k < 3; k++) G.line(ctx, [[36, -18 + k * 12], [64, -18 + k * 12]], { lw: 3, color: INK, seed: seed + 11 + k, amp: 0.2 }); ctx.restore();
    }
    if (shape === 'thumb') { const [tx, ty] = off(ang, 8); finger(-Math.PI / 2, 40, 14, tx, ty - 6); }
    if (shape === 'open' || shape === 'wave') for (let k = -1.5; k <= 1.5; k++) finger(ang + k * 0.38, 44, 11);
    if (shape === 'open' || shape === 'wave') finger(ang + 1.35, 34, 11);
    G.ellipse(ctx, 0, 0, 28, 26, o7(skin, seed, { lw: 6, amp: 0.2 }));
    if (shape === 'one' || shape === 'point') { // the other three fingers curled on the far side of the palm
      ctx.save(); ctx.rotate(fa); G.ellipse(ctx, 14, -s * 9, 17, 19, o7(skin, seed + 3, { lw: 5, amp: 0.2 }));
      for (let k = 0; k < 2; k++) G.line(ctx, [[6, -s * (2 + k * 10)], [26, -s * (4 + k * 10)]], { lw: 3.5, color: INK, seed: seed + 9 + k, amp: 0.3 }); ctx.restore();
    } else if (shape === 'fist' || shape === 'thumb' || shape === 'hold') {
      ctx.save(); ctx.rotate(ang); for (let k = -1; k <= 1; k++) G.line(ctx, [[10, k * 9 - 3], [22, k * 9]], { lw: 4, color: INK, seed: seed + 9 + k, amp: 0.3 }); ctx.restore();
    }
    ctx.restore();
  };

  // 3/4 body turn (o.turn, -1..1; + faces screen-right): the far side of a shape narrows, front details
  // (pocket, drawstrings, neck) slide toward the turn by `d` (0 silhouette .. 1 front surface)
  const TX = (tn, x, d = 0) => { const far = x * tn < 0; return x * (1 - (far ? 0.3 : 0.05) * Math.abs(tn)) + tn * (6 + 34 * d); };
  T.turnX = TX;

  // ---------- GUY ----------
  // o: {x, y, s, pose: 'sit'|'stand', sx, sy, rot, lean, tilt, hx, hy, look:[x,y], lid, eyes, es, brows, mouth, talk,
  //     armL/armR: {h:[x,y] (torso frame), bend, hand, fa, smear:[x,y]}, feet: {l:[x,y], r:[x,y]}, knees,
  //     blanket, bags, sweat, tears, blush, shock, hoodUp, prop (fn drawn in torso frame after arms), legsOff}
  T.guy = (ctx, o) => {
    const s = o.s || 1, pose = o.pose || 'sit';
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(o.rot || 0);
    ctx.scale(s * (o.sx || 1), s * (o.sy || 1));
    if (pose === 'stand') ctx.translate(0, -175);
    if (o.shadow !== false && pose === 'stand') { ctx.fillStyle = 'rgba(20,10,30,0.22)'; ctx.beginPath(); ctx.ellipse(0, 178, 120, 16, 0, 0, Math.PI * 2); ctx.fill(); }
    if (pose === 'sit' && o.shadow !== false) { ctx.fillStyle = 'rgba(30,10,20,0.22)'; ctx.beginPath(); ctx.ellipse(0, 18, 150, 34, 0, 0, Math.PI * 2); ctx.fill(); }
    // standing weight shift: the hips drift over one foot and back, the free knee softens (a ~3 s cycle)
    const ws = pose === 'stand' && !o.still ? Math.sin((G.t + (o.phase || 0)) * 2.1) : 0;
    o = Object.assign({}, o, { ws });
    const sl = o.slouch || 0; // 0..1: the hips roll with the torso instead of staying bolt upright
    if (!o.legsOff && !o.blanket) { ctx.save(); if (sl) { ctx.rotate((o.lean || 0) * 0.5 * sl); ctx.translate(0, 10 * sl); } legs(ctx, sl ? Object.assign({}, o, { knees: [(o.knees || [0, 0])[0] + 0.25 * sl, (o.knees || [0, 0])[1] + 0.25 * sl] }) : o, pose); ctx.restore(); }
    if (ws) ctx.translate(ws * 4, 0);
    if (o.blanket && !o.legsOff) for (const sd of [-1, 1]) G.ellipse(ctx, sd * 52, 182, 40, 20, o7(P.sock, 47 + sd));
    ctx.save();
    ctx.rotate(o.lean || 0);
    // life: breathing (chest rises, shoulders lift) and a nod on stressed syllables while talking
    const tt = G.t + (o.phase || 0), still = o.still ? 0 : 1;
    const br = Math.sin(tt * 2.3) * still;
    ctx.scale(1 - 0.006 * br, 1 + 0.014 * br);
    o = Object.assign({}, o);
    // talking nods follow the smooth phrase envelope (o.env), never the syllable-rate mouth signal
    const ev = (o.env || 0) * still;
    o.hy = (o.hy || 0) - ev * (3 + 3 * Math.sin(tt * 5.3)) + br * 2;
    o.tilt = (o.tilt || 0) + ev * Math.sin(tt * 4.7) * 0.035 + Math.sin(tt * 0.9) * 0.012 * still;
    if (!o.lookFixed && still) { // micro-saccades: the eyes jump to a new spot every 0.9-1.6 s and hold there
      const PER = 1.25, at = (n) => n * PER + (U.hash(n, 31) - 0.5) * 0.34;
      let n = Math.floor(tt / PER); if (tt < at(n)) n--;
      const tgt = (k) => [(U.hash(k, 37) - 0.5) * 0.24, (U.hash(k, 41) - 0.5) * 0.12];
      const a = tgt(n - 1), b = tgt(n), k = clamp((tt - at(n)) / 0.05);
      o.look = [(o.look || [0, 0])[0] + lerp(a[0], b[0], k), (o.look || [0, 0])[1] + lerp(a[1], b[1], k)];
    }
    upper(ctx, o);
    ctx.restore();
    ctx.restore();
  };

  // a foot: a trainer over the sock, or (o.shoesOff) just the sock, toes rounded
  function footAt(ctx, F, sd, o) {
    if (o.shoesOff) { G.ellipse(ctx, F[0] + sd * 8, F[1] - 6, 38, 26, o7(P.sock, 44 + sd)); G.line(ctx, [[F[0] - 20 + sd * 8, F[1] - 22], [F[0] + 24 + sd * 8, F[1] - 22]], { lw: 3.5, color: 'rgba(0,0,0,0.25)', seed: 47 + sd, amp: 0.3 }); return; }
    G.rrect(ctx, F[0] - 22, F[1] - 34, 44, 28, 10, o7(P.sock, 44 + sd, { lw: DETAIL }));
    G.ellipse(ctx, F[0] + sd * 8, F[1] + 2, 40, 22, o7(P.shoe, 46 + sd));
    G.line(ctx, [[F[0] - 26 + sd * 8, F[1] + 10], [F[0] + 34 + sd * 8, F[1] + 10]], { lw: 4, color: P.shoeD, seed: 47 + sd, amp: 0.3 });
  }

  function legs(ctx, o, pose) {
    if (pose === 'sit') {
      const kn = o.knees || [0, 0];
      for (const sd of [-1, 1]) {
        const lift = sd < 0 ? kn[0] : kn[1];
        const tn = clamp(o.bodyTurn ?? o.turn ?? 0, -1, 1), K = [TX(tn, sd * 62) + tn * 10, 42 - lift * 30];
        // relaxed calves: the feet rest a little wider than the knees, the shin bows softly outward
        const F = (o.feet && o.feet[sd < 0 ? 'l' : 'r']) || [TX(tn, sd * 76) + tn * 12, (o.footY || 150) - lift * 40];
        tube(ctx, bez(K, [K[0] + sd * 22, (K[1] + F[1]) / 2], [F[0], F[1] - 18], 8), 54, 40, P.jog, 40 + sd);
        footAt(ctx, F, sd, o);
      }
      // the thighs come toward the camera: short, wide and round, with a contact shadow on the cushion
      ctx.fillStyle = 'rgba(30,10,20,0.26)'; ctx.beginPath(); ctx.ellipse(0, 34, 168, 30, 0, 0, Math.PI * 2); ctx.fill();
      { const tn = clamp(o.bodyTurn ?? o.turn ?? 0, -1, 1); for (const sd of tn < 0 ? [1, -1] : [-1, 1]) { const lift = sd < 0 ? kn[0] : kn[1]; G.ellipse(ctx, TX(tn, sd * 60) + tn * 10, 28 - lift * 30, 64 * (1 - (sd * tn < 0 ? 0.12 * Math.abs(tn) : 0)), 44, o7(P.jog, 48 + sd)); }
        const l = TX(tn, -110), r = TX(tn, 110); G.rrect(ctx, l, -22, r - l, 52, 26, o7(P.jog, 50)); }
    } else {
      const tn = clamp(o.bodyTurn ?? o.turn ?? 0, -1, 1), at = Math.abs(tn);
      // turned: the far leg is drawn first and stands a little behind (higher), the toes point into the turn
      for (const sd of tn < 0 ? [1, -1] : [-1, 1]) {
        const far = sd * tn < 0 ? at : 0, near = sd * tn > 0 ? at : 0;
        const F0 = (o.feet && o.feet[sd < 0 ? 'l' : 'r']) || [sd * 52, 168];
        const F = [TX(tn, F0[0]) + tn * 8, F0[1] - far * 10 + near * 6];
        const ws = o.ws || 0, Hp = [TX(tn, sd * 40) + ws * 4, 10], soft = sd * ws < 0 ? -sd * ws * 0.14 : 0;
        tube(ctx, bez(Hp, hose(Hp, F, sd * ((o.legBend || 0.15) + soft), 40), [F[0], F[1] - 20], 10), 58, 40, P.jog, 52 + sd);
        if (o.shoesOff) footAt(ctx, F, sd, o);
        else { const toe = sd * 10 * (1 - at) + tn * 16; G.rrect(ctx, F[0] - 22, F[1] - 34, 44, 26, 10, o7(P.sock, 54 + sd, { lw: DETAIL })); G.ellipse(ctx, F[0] + toe, F[1] + 2, 44 - far * 8, 22, o7(P.shoe, 56 + sd)); }
      }
      { const l = TX(tn, -92), r = TX(tn, 92); G.rrect(ctx, l + (o.ws || 0) * 4, -26, r - l, 52, 24, o7(P.jog, 58)); }
    }
  }

  function arm(ctx, A0, a, sd, o) {
    const Hd = a.h;
    const A = [A0[0], A0[1] - clamp((A0[1] - Hd[1]) / 260, 0, 1) * 16]; // shoulder rises with a raised arm
    // the elbow always bends OUTWARD (away from the body): of the two possible bends, take the one whose
    // control point lies further out on this arm's side (a.inward flips it for the rare inward pose)
    const mag = Math.abs(a.bend != null ? a.bend : 0.35);
    // Chosen continuously, never by a hard either/or: when the hand passes the shoulder line the arm
    // straightens for a moment and bends the other way, instead of the elbow snapping across in one frame.
    const dx = Hd[0] - A[0], dy = Hd[1] - A[1], dd = Math.hypot(dx, dy) || 1;
    const pref = (-sd * dy - 0.15 * dx) / dd; // > 0: the +bend side is further out
    const side = clamp(pref / 0.25, -1, 1) * (a.inward ? -1 : 1);
    const C = hose(A, Hd, mag * side);
    if (a.smear) { // smear frame: a stretched ghost of the arm + speed lines from where the hand just was
      const S0 = a.smear, d = Math.hypot(Hd[0] - S0[0], Hd[1] - S0[1]);
      if (d > 30) {
        // a soft stretch of the sleeve and hand along the path (no comic speed lines)
        const mid = [lerp(S0[0], Hd[0], 0.5), lerp(S0[1], Hd[1], 0.5)];
        taper(ctx, [S0, mid, Hd], { lw: 46, color: P.hoodie, alpha: 0.45 });
        taper(ctx, [mid, Hd], { lw: 40, color: P.skin, alpha: 0.55 });
      }
    }
    tube(ctx, bez(A, C, Hd, 12), 54, 38, P.hoodie, 60 + sd);
    const end = bez(A, C, Hd, 10); const p9 = end[8];
    const ang = Math.atan2(Hd[1] - p9[1], Hd[0] - p9[0]);
    // cuff
    ctx.save(); ctx.translate(lerp(p9[0], Hd[0], 0.4), lerp(p9[1], Hd[1], 0.4)); ctx.rotate(ang); G.rrect(ctx, -10, -25, 20, 50, 8, o7(P.hoodieD, 66 + sd, { lw: DETAIL })); ctx.restore();
    if (a.prop && a.prop.grip) { // a real grip: palm behind the prop, fingertips and thumb over its edges
      T.hand(ctx, Hd[0], Hd[1], ang, 'hold', 80 + sd * 5, P.skin, a.fa, sd);
      a.prop(ctx, Hd, ang, sd); a.prop.grip(ctx, Hd, ang, sd, P.skin);
    } else if (a.hand !== 'none') {
      if (a.prop) a.prop(ctx, Hd, ang);
      T.hand(ctx, Hd[0], Hd[1], ang, a.hand || 'open', 80 + sd * 5, P.skin, a.fa, sd);
    }
    if (a.propFront) a.propFront(ctx, Hd, ang);
  }

  function upper(ctx, o) {
    const SH = -170, tn = clamp(o.bodyTurn ?? o.turn ?? 0, -1, 1);
    // hand targets follow the turned body: a hand at the far side comes in with that side, one in front
    // of the chest slides with the front of the hoodie
    const turnH = (a) => (tn && a.h ? Object.assign({}, a, { h: [TX(tn, a.h[0], Math.abs(a.h[0]) < 90 ? 0.5 : 0.15), a.h[1]], smear: a.smear ? [TX(tn, a.smear[0], 0.3), a.smear[1]] : a.smear }) : a);
    const aL = turnH(Object.assign({ h: [-96, -30], hand: 'open' }, o.armL || {}));
    const aR = turnH(Object.assign({ h: [96, -30], hand: 'open' }, o.armR || {}));
    const X = (x, d) => TX(tn, x, d);
    // the far arm, when it hangs at the side, goes behind the body (o.armsBehind: both, for hands behind the back)
    const behind = (a, sd) => o.armsBehind || (tn && sd * tn < 0 && Math.abs(tn) > 0.25 && a.h[0] * sd > 70 && a.h[1] > -120 && !a.prop && !o.armsFront);
    const SHL = [X(-80, 0.05), SH + 26], SHR = [X(80, 0.05), SH + 26];
    if (!o.crossed) { if (behind(aL, -1)) arm(ctx, SHL, aL, -1, o); if (behind(aR, 1)) arm(ctx, SHR, aR, 1, o); }
    // torso (hoodie)
    const torso = G.shape(ctx, smoothPts([[-90, 12], [-106, -46], [-99, SH + 52], [-80, SH + 8], [-38, SH - 6], [38, SH - 6], [80, SH + 8], [99, SH + 52], [106, -46], [90, 12]].map(([x, y]) => [X(x, Math.abs(x) < 50 ? 0.25 : 0), y]), 4), o7(P.hoodie, 20, { amp: 0.3 }));
    shadeIn(ctx, torso, 34 - tn * 20, 10, 'rgba(150,70,0,0.22)');
    if (Math.abs(tn) > 0.05) { // turned: the far side of the hoodie shows as a darker side panel
      ctx.save(); ctx.beginPath(); G.path(ctx, torso, true); ctx.clip();
      const fx = X(tn > 0 ? -106 : 106), w = 70 * Math.abs(tn);
      ctx.fillStyle = 'rgba(150,70,0,0.30)'; ctx.fillRect(tn > 0 ? fx - 10 : fx - w + 10, SH - 40, w, 260);
      ctx.restore();
      G.line(ctx, [[tn > 0 ? fx + w - 6 : fx - w + 6, SH + 40], [tn > 0 ? fx + w : fx - w, -20]], { lw: 3.5, color: 'rgba(120,55,0,0.45)', seed: 26, amp: 0.4 });
    }
    outline(ctx, torso);
    { const l = X(-92), r = X(92); G.rrect(ctx, l, -14, r - l, 30, 14, o7(P.hoodieD, 21, { lw: DETAIL })); } // waistband
    const pocket = () => G.poly(ctx, [[-52, -30], [52, -30], [62, -92], [-62, -92]].map(([x, y]) => [X(x, 1), y]), o7(P.hoodieD, 22, { lw: DETAIL, step: 14 }));
    pocket();
    // hood around the neck
    G.rrect(ctx, X(-29, 0.5), SH - 56, 58 * (1 - 0.1 * Math.abs(tn)), 60, 22, o7(P.skinD, 25, { lw: DETAIL })); // neck
    G.ellipse(ctx, X(0, 0.45), SH + 6, 92 * (1 - 0.1 * Math.abs(tn)), 22, o7(P.hoodieD, 23, { lw: 4.5 })); // collar
    for (const sd of [-1, 1]) G.line(ctx, [[X(sd * 22, 1), SH + 18], [X(sd * 26, 1), Math.max(SH + 40, Math.min(SH + 80, -102))]], { lw: 5, color: '#FFF4DE', seed: 24 + sd, amp: 0.5 }); // the strings end above the pocket
    if (o.crossed) { ctx.save(); ctx.translate(tn * 14, 0); crossedArms(ctx, SH); ctx.restore(); }
    const arms = () => {
      const L = () => { if (!behind(aL, -1)) arm(ctx, SHL, aL, -1, o); }, R = () => { if (!behind(aR, 1)) arm(ctx, SHR, aR, 1, o); };
      if (o.armLLast) { R(); L(); } else { L(); R(); }
      if (o.pocketOver && (o.pose || 'sit') === 'stand') pocket(); // standing hands in the pocket: its front goes over the cuffs (seated, it read as a laptop on the lap)
    };
    if (!o.crossed && !o.armsFront) arms();
    ctx.save(); ctx.translate(tn * 18, 0); head(ctx, o); ctx.restore();
    if (o.armsFront && !o.crossed) arms();
    if (o.blanket) blanket(ctx, o);
    if (o.prop) o.prop(ctx);
  }

  // arms crossed over the chest: the upper arms hang at the sides, the forearms overlap (the top one casts a
  // shadow on the one below) and each fist tucks under the other arm
  function crossedArms(ctx, SH) {
    const cuffHand = (from, to, sd, seed) => {
      const ang = Math.atan2(to[1] - from[1], to[0] - from[0]);
      ctx.save(); ctx.translate(lerp(from[0], to[0], 0.86), lerp(from[1], to[1], 0.86)); ctx.rotate(ang); G.rrect(ctx, -10, -23, 20, 46, 8, o7(P.hoodieD, seed, { lw: DETAIL })); ctx.restore();
      T.hand(ctx, to[0], to[1], ang, 'fist', seed + 4, P.skin, null, sd);
    };
    const LE = [-104, -66], RE = [104, -78], LS = [-80, SH + 26], RS = [80, SH + 26];
    const rTo = [-66, -100], lTo = [70, -122];
    tube(ctx, bez(RE, [20, -70], rTo, 10), 46, 40, P.hoodie, 61); cuffHand(RE, rTo, 1, 67); // under
    tube(ctx, bez(LS, [-112, SH + 70], LE, 10), 54, 48, P.hoodie, 62); // left upper arm hides the right fist
    taper(ctx, [[LE[0] + 6, LE[1] + 20], [0, -64], [lTo[0], lTo[1] + 22]], { lw: 30, color: 'rgba(120,60,0,0.28)' }); // shadow
    tube(ctx, bez(LE, [-10, -78], lTo, 10), 48, 40, P.hoodie, 63); cuffHand(LE, lTo, -1, 68); // on top
    tube(ctx, bez(RS, [112, SH + 70], RE, 10), 54, 48, P.hoodie, 64); // right upper arm over the left fist
  }

  function blanket(ctx, o) {
    // a blanket burrito: only the face pokes out
    const hx = o.hx || 0, hy = -318 + (o.hy || 0);
    ctx.save();
    ctx.beginPath();
    const pts = G.wobble(G.polyPts([[-185, 178], [-180, 40], [-170, -120], [-150, -330], [-80, -430], [0, -448], [80, -430], [150, -330], [170, -120], [180, 40], [185, 178]], 22), 90, 1);
    G.path(ctx, pts, true);
    ctx.ellipse(hx, hy + 8, 86, 92, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#4C72B6'; ctx.fill('evenodd');
    ctx.clip('evenodd');
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 10;
    for (let y = -420; y < 200; y += 46) { ctx.beginPath(); for (let x = -180; x <= 180; x += 20) ctx.lineTo(x, y + ((x / 20) % 2 ? 8 : -8)); ctx.stroke(); }
    ctx.fillStyle = 'rgba(20,20,70,0.22)'; ctx.beginPath(); ctx.rect(-400, -600, 800, 900); G.path(ctx, pts.map(([x, y]) => [x - 34, y - 14]), true); ctx.fill('evenodd');
    ctx.restore();
    ctx.save(); ctx.lineWidth = LW; ctx.strokeStyle = INK; ctx.lineJoin = 'round';
    ctx.beginPath(); G.path(ctx, pts, true); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(hx, hy + 8, 86, 92, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    // a fold across the front
    G.line(ctx, [[-130, 60], [-30, 90], [60, 50], [150, 80]], { lw: 6, color: INK, seed: 93 });
  }

  function head(ctx, o) {
    const hx = o.hx || 0, hy = o.hy || 0;
    ctx.save();
    ctx.translate(hx, -214 + hy); // head sits up on a short neck
    ctx.rotate(o.tilt || 0);
    ctx.translate(0, -104);
    const es = o.es || 1;
    if (!o.blanket) {
      const tn = o.turn || 0;
      for (const sd of [-1, 1]) { if (sd * tn > 0.35) continue; const ex = sd * 104 + tn * 12; G.ellipse(ctx, ex, 12, 22, 28, o7(P.skin, 100 + sd)); G.line(ctx, [[ex - sd * 4, 2], [ex + sd * 4, 18]], { lw: 4, color: P.skinD, seed: 102 + sd }); }
    }
    const hpts = []; for (let k = 0; k < 40; k++) { const a = (k / 40) * Math.PI * 2, low = Math.max(0, Math.sin(a)); hpts.push([Math.cos(a) * 106 * (1 + 0.07 * low - 0.03 * Math.max(0, -Math.sin(a))), Math.sin(a) * 110 * (1 - 0.04 * low)]); }
    const hd = G.shape(ctx, hpts, o7(P.skin, 104, { amp: 0.3 }));
    shadeIn(ctx, hd, 30, 26, 'rgba(190,90,70,0.22)'); outline(ctx, hd);
    shine(ctx, -54, -52, 22, 12, 0.25);
    if (!o.blanket) hair(ctx, o);
    face(ctx, o, es);
    ctx.restore();
  }

  function hair(ctx, o) {
    const shock = o.shock || 0, mess = o.mess || 0;
    const outer = [];
    for (let k = 0; k <= 14; k++) {
      const a = Math.PI * (1.04 + (k / 14) * 0.92);
      const r = 118 + (k % 2 ? 14 : 0) + shock * (k % 2 ? 70 : 10) + mess * (k % 3 ? 18 : -4) + (k % 2 ? Math.sin(G.t * 3.1 + k) * 3 : 0);
      const lag = k % 2 ? o.hairLag || [0, 0] : [0, 0], f = Math.abs(Math.cos(a)) * 0.5 + 0.5; // tips trail the head's motion
      outer.push([Math.cos(a) * r + lag[0] * f, Math.sin(a) * r * 1.02 - 6 + lag[1] * f]);
    }
    const tn = o.turn || 0;
    const fr = [[104, -32], [84, -52], [66, -36], [44, -62], [22, -44], [0, -70], [-22, -46], [-46, -64], [-66, -40], [-86, -56], [-106, -30]].map(([x, y]) => [x + tn * 14 * (1 - Math.abs(x) / 130), y]);
    const hp = G.shape(ctx, outer.concat(fr.map(([x, y]) => [x, y - shock * 10])), o7(P.hair, 110));
    shadeIn(ctx, hp, 24, 18, 'rgba(30,10,0,0.28)'); outline(ctx, hp);
    taper(ctx, [[-50, -96], [-10, -112], [36, -100]], { lw: 5, color: P.hairL, seed: 111 });
  }

  function face(ctx, o, es) {
    // 3/4 view: features slide toward the turn, the far eye narrows
    const tn = clamp(o.turn || 0, -1, 1);
    ctx.save(); ctx.translate(tn * 26, 0);
    const look0 = o.look || [0, 0], look = [clamp(look0[0] + tn * 0.35, -1, 1), look0[1]], eyes = o.eyes || 'open';
    const lid = clamp(o.lid || 0, 0, 1);
    const EX = 40, EY = -8;
    // eye bags
    if (o.bags > 1) { ctx.save(); ctx.globalAlpha *= Math.min(0.22, (o.bags - 1) * 0.4); ctx.fillStyle = '#B08AAE'; for (const sd of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sd * EX, EY + 46, 30, 13, 0, 0, Math.PI * 2); ctx.fill(); } ctx.restore(); } // dark circles
    if (o.bags) for (const sd of [-1, 1]) { taper(ctx, [[sd * EX - 24, EY + 40], [sd * EX, EY + 50], [sd * EX + 24, EY + 40]], { lw: 5, color: `rgba(120,70,140,${Math.min(0.9, 0.55 * o.bags)})`, seed: 120 + sd, amp: 0.4 }); taper(ctx, [[sd * EX - 18, EY + 54], [sd * EX, EY + 62], [sd * EX + 18, EY + 54]], { lw: 4, color: `rgba(120,70,140,${Math.min(0.7, 0.35 * o.bags)})`, seed: 122 + sd, amp: 0.4 }); }
    for (const sd of [-1, 1]) {
      const far = sd * tn > 0 ? Math.abs(tn) : 0, cx = sd * EX - tn * 6 * (far ? 1 : 0), cy = EY;
      if (eyes === 'happy') { taper(ctx, [[cx - 22, cy + 10], [cx, cy - 14], [cx + 22, cy + 10]], { lw: 8, color: INK, seed: 130 + sd }); continue; }
      if (eyes === 'closed') { taper(ctx, [[cx - 22, cy], [cx, cy + 12], [cx + 22, cy]], { lw: 8, color: INK, seed: 132 + sd }); continue; }
      if (eyes === 'shut') { taper(ctx, [[cx - 24, cy - 8 * sd * 0], [cx + 24, cy + 6]], { lw: 8, color: INK, seed: 134 + sd }); taper(ctx, [[cx - 22, cy + 10], [cx + 22, cy - 6]].map(([x, y]) => [x, y]), { lw: 0.01, seed: 1 }); continue; }
      if (eyes === 'x') { taper(ctx, [[cx - 18, cy - 18], [cx + 18, cy + 18]], { lw: 8, seed: 136 + sd }); taper(ctx, [[cx + 18, cy - 18], [cx - 18, cy + 18]], { lw: 8, seed: 138 + sd }); continue; }
      const wide = eyes === 'wide';
      const rx = (wide ? 36 : 30) * es * (1 - 0.15 * far), ry = (wide ? 46 : 38) * es;
      G.ellipse(ctx, cx, cy, rx, ry, o7('#FFFFFF', 140 + sd, { lw: 5.5 }));
      const pr = (wide ? 9 : 13) * (o.pupil || 1);
      const px = cx + look[0] * (rx - pr - 6), py = cy + look[1] * (ry - pr - 8);
      ctx.save(); ctx.beginPath(); ctx.ellipse(cx, cy, rx - 3, ry - 3, 0, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(px, py, pr * es, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FFF'; ctx.beginPath(); ctx.arc(px - pr * 0.35, py - pr * 0.4, pr * 0.42 * es, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(px + pr * 0.4, py + pr * 0.35, pr * 0.16 * es, 0, Math.PI * 2); ctx.fill();
      // upper lid (skin) coming down
      const l = eyes === 'tired' ? Math.max(lid, 0.5) : lid;
      if (l > 0.02) {
        const yy = cy - ry + 2 * ry * l;
        ctx.fillStyle = P.skin; ctx.fillRect(cx - rx - 4, cy - ry - 4, 2 * rx + 8, yy - (cy - ry) + 4);
        ctx.restore();
        taper(ctx, [[cx - rx * Math.sqrt(Math.max(0.05, 1 - ((yy - cy) / ry) ** 2)), yy], [cx + rx * Math.sqrt(Math.max(0.05, 1 - ((yy - cy) / ry) ** 2)), yy]], { lw: 7, color: INK, seed: 144 + sd, amp: 0.3 });
      } else ctx.restore();
      // lower lid (squint / smug)
      if (o.squint) { const yy = cy + ry - 2 * ry * o.squint * 0.5; ctx.save(); ctx.beginPath(); ctx.ellipse(cx, cy, rx + 4, ry + 4, 0, 0, Math.PI * 2); ctx.clip(); ctx.fillStyle = P.skin; ctx.fillRect(cx - rx - 5, yy, 2 * rx + 10, ry * 2); ctx.restore(); taper(ctx, [[cx - rx * 0.8, yy], [cx + rx * 0.8, yy]], { lw: 5, color: INK, seed: 146 + sd, amp: 0.3 }); }
    }
    // brows
    const B = { neutral: [0, 0, 0], angry: [-18, 10, 0], sad: [14, -10, 0], up: [-26, -26, 0], smug: [-6, 4, 1], worried: [10, -14, 0], tired: [6, 6, 0] }[o.brows || 'neutral'] || [0, 0, 0];
    for (const sd of [-1, 1]) {
      const raise = B[2] && sd < 0 ? -22 : 0;
      const inner = [sd * 16, EY - 62 + B[1] + raise - (o.shock || 0) * 20], outer = [sd * 66, EY - 62 + B[0] * -0.2 + raise - (o.shock || 0) * 24 + (B[1] > 0 ? -10 : B[1] < 0 ? 8 : 0)];
      taper(ctx, [inner, [(inner[0] + outer[0]) / 2, Math.min(inner[1], outer[1]) - 6], outer], { lw: 12, color: P.hair, seed: 150 + sd, amp: 0.4 });
    }
    // nose
    G.ellipse(ctx, 0, 30, 15, 12, o7(P.skinD, 160, { lw: DETAIL }));
    // blush
    if (o.blush) { ctx.save(); ctx.globalAlpha *= o.blush * 0.6; ctx.fillStyle = P.blush; for (const sd of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sd * 66, 40, 20, 12, 0, 0, Math.PI * 2); ctx.fill(); } ctx.restore(); }
    mouth(ctx, o);
    if (o.sweat) sweat(ctx, o.sweat);
    if (o.tears) tears(ctx, o.tears, EX, EY);
    ctx.restore();
  }

  // the resting shape of each mood mouth, as parameters of the one speaking mouth: open, width, corners
  // (+1 smile .. -1 frown), skew (smirk), teeth. While a shot speaks, only this mouth is drawn, so a word
  // starting or ending never swaps one drawing for another.
  const REST = {
    smile: { o: 0, c: 0.7 }, flat: { o: 0, c: 0 }, talk: { o: 0, c: 0.3 }, frown: { o: 0, c: -0.8 }, wavy: { o: 0, c: -0.35 },
    smirk: { o: 0, c: 0.5, skew: 1 }, o: { o: 0.3, w: 0.55, c: 0 }, grin: { o: 0.22, w: 1.25, c: 1, teeth: 1 },
    big: { o: 0.45, w: 1.15, c: 0.8 }, shout: { o: 0.55, w: 1.2, c: -0.5, teeth: 1 }, gasp: { o: 0.45, w: 0.6, c: -0.45 }, cry: { o: 0.35, w: 1.2, c: -1 },
  };
  function speakMouth(ctx, o, r) {
    const Y = 66, v = o.talk || 0, vw = o.mw || 1;
    const op = clamp(Math.max(r.o || 0, v * (r.o > 0.4 ? 1.15 : 1)), 0, 1.2);
    // a narrow mouth (gasp, o) stays narrow while it speaks: widening it read as a smile
    const narrow = (r.w || 1) < 0.8;
    const w = lerp(r.w || 1, vw, clamp(v * 1.5) * (narrow ? 0.3 : 1)) * (1 + (narrow ? 0.04 : 0.12) * op), c = r.c || 0, sk = r.skew || 0;
    const rx = 32 * w, cy = Y - c * 10, L = [-rx, cy + sk * 6], R = [rx, cy - sk * 12];
    const topM = [sk * 6, Y + c * 8 * (1 - op) - 5 * op], botM = [sk * 6, topM[1] + 3 + 48 * op];
    if (op < 0.05) { taper(ctx, [L, [topM[0], topM[1] + 2], R], { lw: 8, color: INK, seed: 172 }); return; }
    const top = smoothPts([L, topM, R], 10), bot = smoothPts([R, botM, L], 10);
    const poly = top.concat(bot.slice(1));
    G.shape(ctx, poly, { fill: P.mouth, lw: 0, seed: 170, amp: 0.3 });
    ctx.save(); ctx.beginPath(); G.path(ctx, poly, true); ctx.clip();
    if (r.teeth || (!narrow && w > 1.12 && op > 0.15)) { ctx.fillStyle = '#FFFFFF'; ctx.fillRect(-rx, topM[1] - 30, 2 * rx, 30 + Math.min(14, 30 * op)); }
    if (op > 0.3) G.ellipse(ctx, sk * 6, botM[1] - 2, rx * 0.5, 8 + 10 * op, { fill: P.tongue, lw: 0, seed: 171 });
    ctx.restore();
    G.shape(ctx, poly, { fill: null, lw: 6, seed: 170, stroke: INK, amp: 0.3 });
  }
  function mouth(ctx, o) {
    let m = o.mouth || 'smile';
    const talk = o.talk || 0;
    const Y = 66;
    if (o.lips && typeof m === 'string' && REST[m]) return speakMouth(ctx, o, REST[m]);
    if (talk > 0.04 && (m === 'smile' || m === 'flat' || m === 'talk' || m === 'smirk')) m = { o: talk };
    if (typeof m === 'object') { // open talking mouth, size by m.o
      const ry = 6 + 26 * m.o, rx = 30 + 8 * m.o;
      G.shape(ctx, [[-rx, Y - 6], [rx, Y - 6], [rx * 0.7, Y + ry * 0.9], [0, Y + ry * 1.2], [-rx * 0.7, Y + ry * 0.9]], o7(P.mouth, 170, { lw: 6 }));
      if (m.o > 0.35) G.ellipse(ctx, 0, Y + ry * 0.75, rx * 0.5, ry * 0.32, { fill: P.tongue, lw: 0, seed: 171 });
      return;
    }
    switch (m) {
      case 'smile': taper(ctx, [[-36, Y - 8], [0, Y + 12], [36, Y - 8]], { lw: 8, color: INK, seed: 172 }); break;
      case 'flat': taper(ctx, [[-26, Y], [26, Y]], { lw: 8, color: INK, seed: 173 }); break;
      case 'frown': taper(ctx, [[-30, Y + 10], [0, Y - 6], [30, Y + 10]], { lw: 8, color: INK, seed: 174 }); break;
      case 'wavy': taper(ctx, [[-36, Y], [-18, Y - 8], [0, Y + 2], [18, Y - 8], [36, Y + 2]], { lw: 7, color: INK, seed: 175 }); break;
      case 'smirk': taper(ctx, [[-30, Y + 4], [10, Y + 6], [38, Y - 14]], { lw: 8, color: INK, seed: 176 }); break;
      case 'o': G.ellipse(ctx, 4, Y + 4, 13, 16, o7(P.mouth, 177, { lw: 6 })); break;
      case 'grin': {
        G.shape(ctx, [[-50, Y - 10], [50, Y - 10], [40, Y + 22], [0, Y + 34], [-40, Y + 22]], o7('#FFFFFF', 178, { lw: 6 }));
        taper(ctx, [[-44, Y + 8], [44, Y + 8]], { lw: 4, color: INK, seed: 179, amp: 0.3 });
        for (let k = -2; k <= 2; k++) taper(ctx, [[k * 16, Y - 8], [k * 16, Y + 22 - Math.abs(k) * 3]], { lw: 3, color: INK, seed: 180 + k, amp: 0.3 });
        break;
      }
      case 'big': case 'shout': case 'yawn': case 'cry': case 'gasp': {
        const big = m === 'shout' ? [52, 50] : m === 'yawn' ? [36, 62] : m === 'cry' ? [50, 34] : m === 'gasp' ? [26, 34] : [44, 36];
        const [rx, ry] = big;
        const pts = m === 'cry'
          ? [[-rx, Y + ry * 0.5], [-rx * 0.6, Y - 6], [0, Y - 2], [rx * 0.6, Y - 6], [rx, Y + ry * 0.5], [rx * 0.6, Y + ry], [-rx * 0.6, Y + ry]]
          : m === 'big' ? [[-rx, Y - 8], [rx, Y - 8], [rx * 0.75, Y + ry * 0.8], [0, Y + ry], [-rx * 0.75, Y + ry * 0.8]]
            : G.ellPts(0, Y + ry * 0.45, rx, ry * 0.75);
        G.shape(ctx, pts, o7(P.mouth, 185, { lw: 6 }));
        ctx.save(); ctx.beginPath(); G.path(ctx, pts, true); ctx.clip();
        ctx.fillStyle = P.tongue; ctx.beginPath(); ctx.ellipse(0, Y + ry * 1.05, rx * 0.6, ry * 0.4, 0, 0, Math.PI * 2); ctx.fill();
        if (m === 'big' || m === 'shout') { ctx.fillStyle = '#FFF'; ctx.fillRect(-rx, Y - 12, 2 * rx, 12); }
        ctx.restore();
        break;
      }
      case 'chew': { const k = Math.abs(Math.sin(G.t * 14)); G.ellipse(ctx, 0, Y + 2, 22 + 6 * k, 6 + 8 * k, o7(P.mouth, 186, { lw: 6 })); for (const sd of [-1, 1]) G.ellipse(ctx, sd * 70, 44, 22 + 6 * k, 18, o7(P.skin, 187 + sd, { lw: 5 })); break; }
      default: break;
    }
  }

  function sweat(ctx, a) {
    ctx.save(); ctx.globalAlpha *= clamp(a);
    const y = -70 + ((G.t * 90) % 60);
    G.shape(ctx, [[96, y - 34], [110, y - 6], [104, y + 8], [88, y + 8], [84, y - 6]], o7('#9ADCF5', 190, { lw: 5 }));
    G.shape(ctx, [[-110, -40], [-100, -16], [-106, -4], [-120, -4], [-122, -16]], o7('#9ADCF5', 191, { lw: 5 }));
    ctx.restore();
  }
  function tears(ctx, a, EX, EY) {
    for (const sd of [-1, 1]) {
      // two little fountains + streams down the cheeks
      ctx.save(); ctx.globalAlpha *= clamp(a);
      G.limb(ctx, [[sd * EX, EY + 30], [sd * (EX + 6), EY + 80], [sd * (EX + 4), EY + 130]], { color: P.tear, lw: 18, outline: 4, seed: 192 + sd });
      for (let k = 0; k < 4; k++) {
        const ph = ((G.t * 2.4 + k * 0.25) % 1);
        const x = sd * (EX + 20 + ph * 110), y = EY + 10 - Math.sin(ph * Math.PI) * 60 + ph * 120;
        G.ellipse(ctx, x, y, 9, 12, o7(P.tear, 194 + k, { lw: 4 }));
      }
      ctx.restore();
    }
  }

  // the back of Guy's head + shoulders (over-the-shoulder shots), origin = neck
  T.guyBack = (ctx, { x, y, s = 1, tilt = 0, armUp = 0, remote = false }) => {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    G.poly(ctx, [[-190, 200], [-170, 40], [-90, -10], [90, -10], [170, 40], [190, 200]], o7(P.hoodie, 300, { step: 18 }));
    G.ellipse(ctx, 0, -8, 110, 46, o7(P.hoodieD, 301));
    ctx.rotate(tilt);
    for (const sd of [-1, 1]) G.ellipse(ctx, sd * 104, -110, 22, 28, o7(P.skin, 302 + sd));
    G.ellipse(ctx, 0, -116, 108, 112, o7(P.hair, 304));
    for (let k = -2; k <= 2; k++) G.line(ctx, [[k * 30, -210], [k * 34 + 6, -150]], { lw: 4, color: P.hairL, seed: 305 + k });
    ctx.restore();
  };

  // ---------- CAT (grey tabby, sitting) ----------
  // o: {x, y, s, look:[x,y], lid, eyes: 'open'|'closed'|'wide', mouth: 'w'|'flat'|'o', paw: null|'face'|'up', tail, tilt, sx, sy, zzz}
  T.cat = (ctx, o) => {
    const s = o.s || 1;
    ctx.save(); ctx.translate(o.x, o.y); ctx.scale(s * (o.sx || 1) * (1 - 0.01 * Math.sin(G.t * 2.6)), s * (o.sy || 1) * (1 + 0.02 * Math.sin(G.t * 2.6)));
    const t = G.t, tw = Math.sin(t * 2.4) * 0.5 + (o.tail || 0);
    G.limb(ctx, bez([60, -30], [150, -40 + tw * 30], [120 + tw * 30, -150], 10), { color: P.cat, lw: 30, outline: 6, seed: 400 });
    const cb = G.ellipse(ctx, 0, -86, 80, 92, o7(P.cat, 401)); shadeIn(ctx, cb, 26, 18, 'rgba(20,20,50,0.22)'); outline(ctx, cb);
    G.ellipse(ctx, 0, -66, 44, 58, { fill: P.catL, lw: 0, seed: 402 });
    for (const sd of [-1, 1]) G.ellipse(ctx, sd * 34, -8, 30, 18, o7(P.catL, 403 + sd, { lw: 6 }));
    ctx.save(); ctx.translate(0, -196); ctx.rotate(o.tilt || 0);
    for (const sd of [-1, 1]) { G.poly(ctx, [[sd * 30, -50], [sd * 70, -108], [sd * 84, -30]], o7(P.cat, 405 + sd, { step: 14 })); G.poly(ctx, [[sd * 44, -54], [sd * 68, -88], [sd * 74, -46]], { fill: '#E9A3B0', lw: 0, seed: 407 + sd, step: 12 }); }
    const ch = G.ellipse(ctx, 0, 0, 90, 76, o7(P.cat, 409)); shadeIn(ctx, ch, 26, 20, 'rgba(20,20,50,0.22)'); outline(ctx, ch);
    for (let k = -1; k <= 1; k++) G.line(ctx, [[k * 18, -72], [k * 20, -44]], { lw: 7, color: P.catD, seed: 410 + k });
    const look = o.look || [0, 0], eyes = o.eyes || 'open', lid = o.lid || 0;
    for (const sd of [-1, 1]) {
      const cx = sd * 36, cy = -6;
      if (eyes === 'closed') { G.line(ctx, [[cx - 18, cy], [cx, cy + 10], [cx + 18, cy]], { lw: 7, seed: 414 + sd }); continue; }
      const rx = eyes === 'wide' ? 26 : 22, ry = eyes === 'wide' ? 30 : 26;
      G.ellipse(ctx, cx, cy, rx, ry, o7(P.catEye, 416 + sd, { lw: 5 }));
      ctx.save(); ctx.beginPath(); ctx.ellipse(cx, cy, rx - 2, ry - 2, 0, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(cx + look[0] * 8, cy + look[1] * 8, eyes === 'wide' ? 10 : 6, 18, 0, 0, Math.PI * 2); ctx.fill();
      if (lid > 0.02) { const yy = cy - ry + 2 * ry * lid; ctx.fillStyle = P.cat; ctx.fillRect(cx - rx - 3, cy - ry - 3, 2 * rx + 6, yy - (cy - ry) + 3); }
      ctx.restore();
      if (lid > 0.02) { const yy = cy - ry + 2 * ry * lid; G.line(ctx, [[cx - rx + 2, yy], [cx + rx - 2, yy]], { lw: 6, seed: 418 + sd, amp: 0.3 }); }
    }
    G.poly(ctx, [[-10, 26], [10, 26], [0, 38]], { fill: '#E07A8E', lw: 4, seed: 420, step: 8 });
    const m = o.mouth || 'w';
    if (m === 'w') G.line(ctx, [[-20, 44], [-10, 52], [0, 42], [10, 52], [20, 44]], { lw: 5, seed: 421 });
    else if (m === 'flat') G.line(ctx, [[-16, 48], [16, 48]], { lw: 5, seed: 422 });
    else if (m === 'o') G.ellipse(ctx, 0, 52, 10, 13, o7(P.mouth, 423, { lw: 4 }));
    for (const sd of [-1, 1]) for (let k = 0; k < 2; k++) G.line(ctx, [[sd * 40, 34 + k * 10], [sd * 104, 26 + k * 18]], { lw: 3, seed: 424 + k + sd, amp: 0.4 });
    ctx.restore();
    if (o.paw === 'face') { // facepalm: the paw swings up into place (pawK 0..1, overshooting) instead of appearing
      const k = o.pawK == null ? 1 : o.pawK, E = [lerp(-70, -24, k), lerp(-60, -206, k)], dx = E[0] + 24, dy = E[1] + 206;
      G.limb(ctx, bez([-50, -110], [lerp(-80, -90, k), lerp(-90, -170, k)], E, 8), { color: P.cat, lw: 34, outline: 6, seed: 430 });
      G.ellipse(ctx, -16 + dx, -206 + dy, 40, 30, o7(P.catL, 431));
      for (let j = -1; j <= 1; j++) G.line(ctx, [[-16 + dx + j * 14, -230 + dy], [-16 + dx + j * 14, -214 + dy]], { lw: 4, seed: 432 + j });
    }
    if (o.zzz) zzz(ctx, 70, -300, o.zzz);
    ctx.restore();
  };

  // floating Zzz (k = 0..1 visibility)
  function zzz(ctx, x, y, k) {
    for (let i = 0; i < 3; i++) {
      const ph = (G.t * 0.6 + i / 3) % 1;
      G.text(ctx, 'z', x + ph * 60 + i * 8, y - ph * 120, { size: 40 + i * 14, fam: 'Bungee', color: '#FFFFFF', stroke: INK, strokeW: 8, alpha: k * Math.sin(ph * Math.PI) });
    }
  }
  T.zzz = zzz;

  // ---------- BIRD ----------
  T.bird = (ctx, o) => {
    const s = o.s || 1, sing = o.sing || 0, col = o.color || '#5AA0E0';
    ctx.save(); ctx.translate(o.x, o.y); ctx.scale(s * (o.facing || 1), s);
    ctx.rotate(o.rot || 0);
    const bob = Math.sin(G.t * 9 + (o.seed || 0)) * 4 * (o.bob ?? 1);
    ctx.translate(0, bob);
    for (const sd of [-1, 1]) G.line(ctx, [[sd * 10, 34], [sd * 12, 52]], { lw: 5, color: '#E8A23A', seed: 500 + sd });
    G.poly(ctx, [[-36, 4], [-74, -10], [-70, 22]], o7(G.tint(col, -0.25), 503, { step: 10 }));
    const bb = G.ellipse(ctx, 0, 0, 46, 42, o7(col, 504)); shadeIn(ctx, bb, 16, 14, 'rgba(20,20,60,0.22)'); outline(ctx, bb, 6);
    G.ellipse(ctx, 6, 14, 28, 22, { fill: G.tint(col, 0.55), lw: 0, seed: 505 });
    const fl = Math.sin(G.t * 26) * (o.flap || 0);
    ctx.save(); ctx.translate(-10, 0); ctx.rotate(-0.2 - fl * 0.8); G.ellipse(ctx, -16, 2, 26, 16, o7(G.tint(col, -0.15), 506, { lw: 5 })); ctx.restore();
    // eye
    const eyeW = o.angry ? 0.5 : 0;
    G.ellipse(ctx, 18, -14, 14, 16, o7('#FFF', 507, { lw: 4 }));
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(22, -12, 6, 0, Math.PI * 2); ctx.fill();
    if (o.closed) { ctx.fillStyle = col; ctx.fillRect(4, -32, 30, 22); G.line(ctx, [[6, -12], [18, -6], [30, -12]], { lw: 4, seed: 508 }); }
    if (eyeW) G.line(ctx, [[4, -34], [32, -24]], { lw: 5, seed: 509 });
    // beak opens to sing
    const op = 4 + sing * 18;
    G.poly(ctx, [[38, -8], [66, -6 - op * 0.3], [38, -2]], o7('#F2B84B', 510, { lw: 4, step: 8 }));
    G.poly(ctx, [[38, 0], [62, 4 + op * 0.7], [38, 6]], o7('#E8962E', 511, { lw: 4, step: 8 }));
    ctx.restore();
  };

  // music notes rising from (x, y)
  T.notes = (ctx, x, y, t, k = 1, seed = 0, col = '#FFFFFF') => {
    for (let i = 0; i < 4; i++) {
      const ph = (t * 0.9 + i / 4 + seed * 0.13) % 1;
      const xx = x + Math.sin(ph * 6 + i) * 30 + ph * 80, yy = y - ph * 220;
      ctx.save(); ctx.globalAlpha *= k * Math.sin(ph * Math.PI);
      G.text(ctx, i % 2 ? '♪' : '♫', xx, yy, { size: 64, fam: 'Inter', weight: 800, color: col, stroke: INK, strokeW: 8, boil: 0 });
      ctx.restore();
    }
  };

  globalThis.Toon = T;
})();
