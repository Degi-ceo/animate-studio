// Set "twoShot".
// two characters: the hero (left) and a second one (right): another cast member or a second self
(function () {
  Lib.define('set', 'twoShot', {
    order: 13,
    describe: 'hero (left) with a second character (right): with.who = a cast extra name or "self"; interaction: talk | argue | handshake | hug. bg: "room" or a burst colour.',
    anchors: { face: [540, 1290], // aimed below the faces: heads high in frame, the shot cut at the waist
      // head centres for effects over a head: feet at y 1680, scale 1.1, the face 416 units above the feet
      fx: { hero: [340, 1222], other: [740, 1222], heroHug: [410, 1222], otherHug: [670, 1222] } },
    cam: { zoom: { '*': 1.5, close: 1.75, wide: 1.15 } }, // waist up: the two fill the frame
    tags: ['hero'],
    wideSafe: true,
  }, (E) => {
    const { U, G, T, Wd, UI, S, EP, W, H, X0, XW, PI, INK, clamp, lerp, ease, kf, pop, spring, sstep, pt, guy, heroPose, withPal, palFor, HERO, MODE, skyOf, lightOf, HIP, sofaRoom, bedroomBase, burstBG, branchSky, BG, CAT, MOODS, PROPS, standBase, label, fitText, blink, talk, vis, talkEnv } = E;
    return (ctx, t, sh) => {
      const mode = MODE(sh), w = sh.with || {};
      if (sh.bg === 'room') { sofaRoom(ctx, t, Object.assign({}, sh, { cat: 'none' }), () => {}); ctx.fillStyle = 'rgba(0,0,0,0)'; }
      else { burstBG(ctx, t, sh.bgColors || ['#3B4A82', '#2E3D6A']); ctx.fillStyle = '#B5784B'; ctx.fillRect(X0, 1500, XW, H); G.line(ctx, [[X0, 1500], [X0 + XW, 1500]], { lw: 6, seed: 1330 }); }
      const other = (EP.cast && EP.cast.extras && EP.cast.extras[w.who]) || null;
      const inter = sh.interaction || 'talk';
      const pump = inter === 'handshake' ? Math.sin(clamp((t - sh.at - 0.3) / 1.2) * PI * 5) * 40 : 0;
      const SEP = 200, SC = 1.1, Y = 1680, MEET = 1330; // half the gap between them, their scale, feet line, where hands meet
      const me = (u, sd, mood, isHero) => {
        const m = MOODS[mood] || MOODS.neutral;
        const lt = u - sh.at;
        const p = Object.assign({ x: 540 + sd * SEP, y: Y, s: SC, pose: 'stand', lid: blink(u, 4 + sd), look: [-sd * 0.6, 0], tilt: sd * 0.05, turn: -sd, bodyTurn: inter === 'talk' ? -sd * 0.4 : 0 }, m); // 3/4: they face each other (the body turns less; hands that meet stay calibrated frontal)
        const near = sd < 0 ? 'armR' : 'armL', far = sd < 0 ? 'armL' : 'armR';
        if (inter === 'handshake') { p[near] = pt(-sd * ((SEP - 58) / SC), (MEET + pump - Y) / SC + 175, 'none', { bend: 0.25, noSmear: true }); p[far] = pt(sd * 110, -30); } // sleeves end at the wrist: the set draws the clasped hands
        else if (inter === 'argue') { p[near] = pt(-sd * (105 + Math.sin(lt * 20 + sd) * 14), -270, /* kept near his own body: the two hands never meet in the middle */ 'point', { fa: sd < 0 ? -0.2 : PI + 0.2, noSmear: true }); p[far] = pt(sd * 150, -240 + Math.sin(lt * 16) * 30, 'fist', { noSmear: true }); }
        else if (inter === 'hug') { p.x = 540 + sd * 130; p[near] = pt(-sd * 170, -170, 'open', { noSmear: true }); p[far] = pt(sd * 110, -30); }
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
      if (inter === 'handshake') { // one clasp: joined palms, his fingers wrapped round the other hand, the other's thumb on top
        const cx = 540, cy = MEET + pump, sk = palFor(HERO).skin;
        G.rrect(ctx, cx - 66, cy - 30, 132, 60, 28, { fill: sk, lw: 6, seed: 1335, stroke: INK });
        for (let k = 0; k < 3; k++) G.line(ctx, [[cx - 30 + k * 18, cy - 24], [cx - 22 + k * 18, cy + 26]], { lw: 4, color: INK, seed: 1336 + k, amp: 0.3 });
        G.rrect(ctx, cx - 4, cy - 44, 56, 22, 11, { fill: sk, lw: 6, seed: 1339, stroke: INK });
      }
      if (inter === 'handshake' && t > sh.at + 0.2) for (let i = 0; i < 6; i++) { const a = (i / 6) * 2 * PI + t * 2; G.star(ctx, 540 + Math.cos(a) * 90, MEET + pump + Math.sin(a) * 60, 18, { fill: '#FFE38A', rot: t * 3 }); }
      if (sh.bg === 'room') { const lm = lightOf(mode); if (lm) Wd.light(ctx, lm, { x: 540, y: 900, r: 1300 }); }
    };
  });
})();
