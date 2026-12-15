// Effects. layer: "over" = drawn over the shot (in stage space, around the face anchor f), "under" = before
// the set, "pose" = applied to the hero's face, "cam" = camera, "film" = colour of the whole shot,
// "edit" = handled by the pipeline (the rewind montage). Effects draw in the order they are defined.
(function () {
  Lib.group('fx', {
    sweat: { layer: 'pose', describe: 'sweat drops' },
    tears: { layer: 'pose', describe: 'tears' },
    blush: { layer: 'pose', describe: 'blushing cheeks' },
    burst: { layer: 'under', describe: 'sunburst behind the shot (bg colour)' },
    rays: { layer: 'over', describe: 'light rays from behind the hero' },
    speedLines: { layer: 'over', describe: 'manga speed lines around the face' },
    zzz: { layer: 'over', describe: 'sleepy Zs' },
    notes: { layer: 'over', describe: 'music notes' },
    stars: { layer: 'over', describe: 'stars circling the head (dizzy)' },
    vein: { layer: 'over', describe: 'angry anime vein' },
    hearts: { layer: 'over', describe: 'hearts floating up' },
    question: { layer: 'over', describe: 'a big ? next to the head' },
    exclaim: { layer: 'over', describe: 'a big ! pops next to the head' },
    symbols: { layer: 'over', describe: '#!?@! swearing symbols' },
    tumbleweed: { layer: 'over', describe: 'a tumbleweed rolls past (awkward silence)' },
    shake: { layer: 'cam', describe: 'camera shake on the shot' },
    handheld: { layer: 'cam', describe: 'handheld drift' },
    grey: { layer: 'film', describe: 'colour drains to grey' },
    rewind: { layer: 'edit', describe: 'VHS rewind of the film so far plays before this shot (flashback)' },
  }, (E) => {
    const { U, G, T, W, H, PI, INK, clamp, ease, pop, burstBG, BG } = E;
    function speedLines(ctx, cx, cy, t, k = 1, col = '#FFFFFF') {
      ctx.save(); ctx.globalAlpha *= 0.55 * k; ctx.strokeStyle = col; ctx.lineCap = 'round';
      for (let i = 0; i < 36; i++) { const a = (i / 36) * 2 * PI + U.hash(i, Math.floor(t * 12)) * 0.15; const r0 = 520 + U.hash(i, 5, Math.floor(t * 12)) * 160; ctx.lineWidth = 6 + U.hash(i, 3) * 10; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); ctx.lineTo(cx + Math.cos(a) * 1500, cy + Math.sin(a) * 1500); ctx.stroke(); }
      ctx.restore();
    }
    function vein(ctx, x, y, t) { const vk = 1 + 0.15 * Math.sin(t * 20); ctx.save(); ctx.translate(x, y); ctx.scale(vk, vk); for (let i = 0; i < 4; i++) { ctx.save(); ctx.rotate(i * PI / 2); G.limb(ctx, [[8, 8], [30, 14], [34, 36]], { color: '#E6402E', lw: 12, outline: 4, seed: 1380 + i }); ctx.restore(); } ctx.restore(); }
    return {
      burst: (ctx, t, sh, f) => burstBG(ctx, t, BG[sh.bg] || BG.red, f[0], f[1]),
      rays: (ctx, t, sh, f, lt) => { ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.45; G.rays(ctx, f[0], f[1], { n: 18, r0: 200, r1: 900, color: '#FFF2B0', lw: 18, alpha: 0.6, spin: t * 0.3 }); ctx.restore(); },
      speedLines: (ctx, t, sh, f, lt) => { speedLines(ctx, f[0], f[1], t); },
      zzz: (ctx, t, sh, f, lt) => { T.zzz(ctx, f[0] + 180, f[1] - 200, clamp(lt / 0.3)); },
      notes: (ctx, t, sh, f, lt) => { T.notes(ctx, f[0] - 300, f[1] - 260, t, 0.8, 3); },
      stars: (ctx, t, sh, f, lt) => { for (let i = 0; i < 6; i++) { const a = (i / 6) * 2 * PI + t * 2; G.star(ctx, f[0] + Math.cos(a) * 230, f[1] - 270 + Math.sin(a) * 40, 22, { fill: '#FFE38A', rot: t * 3 }); } }, // above the hair, clear of the eyes
      vein: (ctx, t, sh, f, lt) => { vein(ctx, f[0] + 140, f[1] - 140, t); },
      hearts: (ctx, t, sh, f, lt) => { for (let i = 0; i < 5; i++) { const ph = (lt * 0.6 + i / 5) % 1; ctx.save(); ctx.globalAlpha = 1 - ph; G.text(ctx, '♥', f[0] - 200 + i * 100, f[1] - 150 - ph * 300, { size: 60, color: '#FF5A7A', align: 'center', boil: 0 }); ctx.restore(); } },
      question: (ctx, t, sh, f, lt) => { G.text(ctx, '?', f[0] + 170, f[1] - 170 + Math.sin(t * 6) * 10, { size: 140, fam: 'Bungee', color: '#FFD23F', stroke: INK, strokeW: 14, align: 'center', boil: 0.4 }); },
      exclaim: (ctx, t, sh, f, lt) => { const k = pop(t, sh.at + 0.05, 0.2); ctx.save(); ctx.translate(f[0] + 170, f[1] - 190); ctx.scale(k, k); G.text(ctx, '!', 0, 0, { size: 170, fam: 'Bungee', color: '#FF3A30', stroke: INK, strokeW: 14, align: 'center', boil: 0.4 }); ctx.restore(); },
      symbols: (ctx, t, sh, f, lt) => { G.text(ctx, '#!?@!', f[0] + 150, f[1] - 180, { size: 74, fam: 'Bungee', color: '#FF3A30', stroke: INK, strokeW: 12, align: 'center', alpha: clamp(lt / 0.15) }); },
      tumbleweed: (ctx, t, sh, f, lt) => { const tw = lt * 900; ctx.save(); ctx.translate(f[0] - 560 + tw, f[1] + 640 - Math.abs(Math.sin(lt * 7)) * 40); ctx.scale(1.6, 1.6); ctx.rotate(tw / 60); /* rolls (and bounces) across the lower middle of the shot */ ctx.strokeStyle = '#8A6A3A'; ctx.lineWidth = 6; for (let i = 0; i < 10; i++) { ctx.beginPath(); ctx.arc(0, 0, 30 + i * 3, i, i + 3); ctx.stroke(); } ctx.restore(); },
    };
  });
})();
