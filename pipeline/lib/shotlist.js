// The second-by-second plan of a built timeline: for every second of the film, what is said, which shot is
// on screen (scene, camera, acting), and every event that lands in it (cuts, effects, stamps, sounds, overlays,
// music changes). Also finds "dead" stretches where nothing changes for too long. Written as shotlist.md.
const f1 = (t) => t.toFixed(1);
const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

function shotLine(s) {
  const who = s.scene === 'card' ? `card "${(s.card || {}).big || ''}"` : s.scene;
  const bits = [who, s.time, s.cam && `cam ${s.cam}${s.camMove ? '/' + s.camMove : ''}`];
  if (!['card', 'insert', 'birds', 'cat', 'tvScreen'].includes(s.scene)) bits.push(`${s.mood}${s.action && s.action !== 'idle' ? ' + ' + s.action : ''}${s.motion && s.motion !== 'none' ? ' + ' + s.motion : ''}`);
  if (s.cat && s.cat !== 'none') bits.push(`cat ${s.cat}`);
  if (s.screen) bits.push(`TV ${s.screen.state}`);
  if (s.object) bits.push(`${s.object}${s.objectLabel ? ' "' + s.objectLabel + '"' : ''}`);
  if (s.with) bits.push(`with ${s.with.who}${s.interaction ? ' (' + s.interaction + ')' : ''}`);
  if (s.fx && s.fx.length) bits.push(`fx ${s.fx.join(',')}`);
  return bits.filter(Boolean).join(' · ');
}

// every event with a time
function events(tl) {
  const ev = [];
  tl.SHOTS.forEach((s, i) => ev.push({ t: s.at, kind: 'cut', text: `${i ? (s.in || 'cut').toUpperCase() : 'OPEN'} → #${i + 1} ${s.scene}` }));
  tl.SHOTS.forEach((s) => (s.stamps || []).forEach((st) => ev.push({ t: st.t, kind: 'stamp', text: st.text ? `stamp "${st.text}"${st.hit ? ' (HIT)' : ''}` : 'HIT (flash+shake)' })));
  (tl.SFX || []).forEach((x) => ev.push({ t: x.t, kind: 'sfx', text: `♪ ${x.name}` }));
  (tl.TITLES || []).forEach(([a, , txt]) => ev.push({ t: a, kind: 'overlay', text: `title "${txt}"` }));
  (tl.TIMES || []).forEach(([a, , txt]) => ev.push({ t: a, kind: 'overlay', text: `clock ${txt}` }));
  (tl.PHONES || []).forEach((p) => ev.push({ t: p.t0, kind: 'overlay', text: p.kind === 'chat' ? `phone chat: ${p.group || p.name || ''} (${(p.msgs || []).length} msg${p.seen ? ', seen' : ''}${p.draft ? ', draft' : ''}${p.thumb ? ', thumb' : ''})` : p.kind === 'story' ? `phone story: ${p.name || ''} ${p.scene || ''}` : `phone ${p.app}: ${p.big}${p.title ? ' / ' + p.title : ''}` }));
  tl.SHOTS.forEach((s) => (s.punchIns || []).forEach((t) => ev.push({ t, kind: 'punch', text: 'camera punch-in' })));
  (tl.HUD || []).slice(1).forEach((h) => ev.push({ t: h.t, kind: 'overlay', text: `HUD ${h.items.map((x) => `${x.label} ${x.bad ? '!' : ''}${x.value}`).join(', ')}` }));
  (tl.FLASH || []).forEach((t) => ev.push({ t, kind: 'flash', text: 'flash' }));
  (tl.REWIND || []).forEach(([a]) => ev.push({ t: a, kind: 'overlay', text: 'VHS rewind' }));
  (tl.MUSIC || []).forEach((m) => ev.push({ t: m.t, kind: 'music', text: `music → ${m.mood}` }));
  return ev.sort((a, b) => a.t - b.t);
}

// stretches longer than `max` seconds with no visual change (cut, stamp, flash, overlay)
function deadAir(tl, max = 2.2) {
  const vis = events(tl).filter((e) => ['cut', 'stamp', 'flash', 'overlay'].includes(e.kind)).map((e) => e.t);
  vis.push(tl.DURATION);
  const out = []; let last = 0;
  for (const t of vis) { if (t - last > max) out.push([last, t]); last = Math.max(last, t); }
  return out;
}

function build(tl) {
  const ev = events(tl), dead = deadAir(tl);
  const L = [`# ${tl.title}: plan sekunda po sekundzie`, '', `${f1(tl.DURATION)} s · ${tl.SHOTS.length} ujęć · średnio ${f1(tl.DURATION / tl.SHOTS.length)} s na ujęcie · ${ev.filter((e) => e.kind === 'sfx').length} efektów dźwiękowych`, ''];
  if (dead.length) L.push(`⚠ martwe fragmenty (nic się nie zmienia przez > 2.2 s): ${dead.map(([a, b]) => `${f1(a)}–${f1(b)} s`).join(', ')}`, '');

  L.push('## Ujęcia', '', '| # | czas | tekst | co widać |', '|---|---|---|---|');
  tl.SHOTS.forEach((s, i) => {
    const said = tl.WORDS.filter(([, a]) => a >= s.at - 0.05 && a < s.end - 0.05).map(([w]) => w).join(' ');
    L.push(`| ${i + 1} | ${f1(s.at)}–${f1(s.end)} | ${said || '—'} | ${shotLine(s)} |`);
  });

  L.push('', '## Sekunda po sekundzie', '', '| s | mówi | na ekranie | zdarzenia |', '|---|---|---|---|');
  for (let s = 0; s < Math.ceil(tl.DURATION); s++) {
    const said = tl.WORDS.filter(([, a]) => a >= s && a < s + 1).map(([w]) => w).join(' ');
    const shot = tl.SHOTS.filter((x) => x.at < s + 1 && x.end > s).map((x) => `#${tl.SHOTS.indexOf(x) + 1} ${x.scene}`).join(' → ');
    const here = ev.filter((e) => e.t >= s && e.t < s + 1 && e.kind !== 'cut').map((e) => `${f1(e.t)} ${e.text}`).join('; ');
    const isDead = dead.some(([a, b]) => s >= a && s + 1 <= b + 0.01);
    L.push(`| ${mmss(s)} | ${said || '·'} | ${shot} | ${here || (isDead ? '⚠ nic' : '')} |`);
  }
  return L.join('\n') + '\n';
}

module.exports = { build, events, deadAir };
