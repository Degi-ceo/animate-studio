// What the channel has already used, and whether something new repeats it. Shared by ideate (ideas) and
// write (scripts). Three levels:
//   lines  every spoken line of every episode (punchlines live in the middle, not just in the title)
//   gags   on-screen signatures: scene + stamp word, insert object + label, fridge note, card, title, phone screen
//   ideas  title / premise / hook / twist / loop (ideate)
const fs = require('fs');
const path = require('path');
const E = require('./episode');

const SIMILAR = 0.5; // ideas: Jaccard overlap of content words that counts as "the same"
const LINE_SIMILAR = 0.75; // lines: stricter, and only for lines with >= 3 content words
const STOP = new Set('the a an and or but of to in on at for with my your his her its is are was were be been i im me you he she it we they this that just one so very not no yes then than when what who how all from into out up down off over again too can will do does did dont have has had get got oh'.split(' '));

const norm = (s) => E.stripTags(String(s || '')).toLowerCase().replace(/[^a-z0-9ąćęłńóśźż' ]+/g, ' ').replace(/'/g, '').replace(/\s+/g, ' ').trim();
const words = (s) => new Set(norm(s).split(' ').map((w) => w.replace(/s$/, '')).filter((w) => w.length > 2 && !STOP.has(w)));
function jaccard(a, b) {
  const A = words(a), B = words(b);
  if (!A.size || !B.size) return 0;
  let n = 0; for (const w of A) if (B.has(w)) n++;
  return n / (A.size + B.size - n);
}
const shotsOf = (ep) => (ep.beats || []).flatMap((b) => b.shots || (b.shot ? [b.shot] : []));

// on-screen signatures of an episode (generic sound words count only together with their scene)
function gags(ep) {
  const out = new Set();
  for (const s of shotsOf(ep)) {
    const st = s.stamp && String(s.stamp.text || '').trim().toUpperCase();
    if (st) out.add(`${s.scene} + stamp "${st}"`);
    if (s.scene === 'insert' && s.objectLabel) out.add(`insert ${s.object || ''} "${String(s.objectLabel).toUpperCase()}"`);
    if (s.note && s.note.length) out.add('a note on the fridge'); // the gag itself, whatever it says
    if (s.card && s.card.big) out.add(`card "${String(s.card.big).toUpperCase()}"`);
    if (s.title) out.add(`title "${String(s.title).toUpperCase()}"`);
    if (s.phone && s.phone.big) out.add(`phone "${String(s.phone.big).toUpperCase()}"`);
  }
  return [...out];
}

// one record per episode folder (folders without episode.json and idea.json are not episodes yet)
function history(root, { exclude = [] } = {}) {
  const dir = require('./paths').episodes(root);
  if (!fs.existsSync(dir)) return [];
  const read = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };
  return fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && !exclude.includes(d.name)).map((d) => {
    const ep0 = read(path.join(dir, d.name, 'episode.json')), idea0 = read(path.join(dir, d.name, 'idea.json'));
    if (!ep0 && !idea0) return null;
    const ep = ep0 || {}, idea = idea0 || {};
    const beats = Array.isArray(ep.beats) ? ep.beats : [];
    const shots = shotsOf(ep);
    const say = (b) => (b ? E.stripTags(b.say) : '');
    return {
      slug: d.name,
      title: ep.title || idea.title || d.name,
      premise: ep.premise || idea.premise || '',
      hook: idea.hook || say(beats[0]),
      twist: idea.twist || '',
      loop: idea.loop || say(beats[beats.length - 1]),
      lines: beats.map(say).filter(Boolean),
      gags: gags(ep),
      huds: [...new Set([...(ep.hud || []).map((h) => h.label), ...shots.flatMap((s) => Object.keys(s.hud || {}))])],
      titles: [...new Set(shots.map((s) => s.title).filter(Boolean))],
      scenes: [...new Set(shots.map((s) => s.scene).filter(Boolean))],
    };
  }).filter((h) => h && h.title);
}

// the prompt's "already made" block: ideas, every line, every gag
function historyText(h) {
  if (!h.length) return 'none yet';
  return h.map((x) => [
    `- "${x.title}": ${x.premise}${x.twist ? ` | twist: ${x.twist}` : ''}${x.huds.length ? ` | HUD: ${x.huds.join(' / ')}` : ''}`,
    x.lines.length ? `  lines: ${x.lines.map((l) => `"${l}"`).join(' ')}` : '',
    x.gags.length ? `  on-screen gags: ${x.gags.join('; ')}` : '',
  ].filter(Boolean).join('\n')).join('\n');
}

// does a short text repeat a line said before? (exact after normalising, or very close with >= 3 content words)
function lineRepeat(text, past) {
  const n = norm(text);
  if (!n) return null;
  for (const p of past) for (const l of p.lines || []) {
    if (norm(l) === n && n.split(' ').length >= 2) return { line: l, ep: p.title, how: 'the same words' };
    if (words(l).size >= 3 && words(text).size >= 3) { const s = jaccard(text, l); if (s >= LINE_SIMILAR) return { line: l, ep: p.title, how: `${Math.round(s * 100)}% the same words` }; }
  }
  return null;
}

// an idea: the same as something made (title/premise/hook/twist/loop, or a hook/twist/loop/title that is an old line)
function ideaRepeat(c, past) {
  for (const p of past) {
    if (E.slugify(c.title) === E.slugify(p.title)) return `same title as "${p.title}"`;
    const pairs = [['title', 'title'], ['premise', 'premise'], ['hook', 'hook'], ['twist', 'twist'], ['loop', 'loop'], ['hook', 'loop'], ['loop', 'hook']];
    for (const [a, b] of pairs) {
      const s = jaccard(c[a], p[b]);
      if (s >= SIMILAR) return `${a} repeats the ${b} of "${p.title}" (${Math.round(s * 100)}% the same words)`;
    }
    for (const k of ['hook', 'loop', 'title', 'twist']) {
      for (const l of p.lines || []) {
        if (norm(l) && norm(c[k]) === norm(l)) return `${k} is a line from "${p.title}": "${l}"`;
        const A = words(c[k]), s = jaccard(c[k], l);
        if (A.size >= 2 && words(l).size >= 2 && s >= 0.66) return `${k} repeats the line "${l}" from "${p.title}" (${Math.round(s * 100)}% the same words)`;
      }
    }
  }
  return null;
}

// a script: every spoken line and on-screen gag that an earlier episode already used -> [errors]
function scriptRepeats(ep, past) {
  const errs = [];
  (ep.beats || []).forEach((b, i) => {
    const r = lineRepeat(b.say, past);
    if (r) errs.push(`beats[${i}].say "${E.stripTags(b.say)}" repeats "${r.line}" from "${r.ep}" (${r.how}): write a new line`);
  });
  const old = new Map(); for (const p of past) for (const g of p.gags || []) if (!old.has(g)) old.set(g, p.title);
  for (const g of gags(ep)) if (old.has(g)) errs.push(`on-screen gag ${g} was already used in "${old.get(g)}": invent a new one`);
  return errs;
}

module.exports = { history, historyText, gags, jaccard, words, norm, lineRepeat, ideaRepeat, scriptRepeats, SIMILAR, LINE_SIMILAR };
