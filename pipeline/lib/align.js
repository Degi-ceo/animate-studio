// Map each beat of the script to time in the voiceover.
// The speech-to-text words (what was actually said, with times) are aligned to the script words with a
// minimum-edit-distance alignment, so small differences (numbers, "p.m." vs "PM", a dropped word) are fine.
const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const numWords = (n) => (n < 20 ? [ONES[n]] : n < 100 ? [TENS[Math.floor(n / 10)]].concat(n % 10 ? [ONES[n % 10]] : []) : [String(n)]);

// one raw word -> one or more comparable tokens
function tokens(word) {
  let w = String(word).toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9ąćęłńóśźż':.]/g, '');
  w = w.replace(/^(\d+):(\d+)$/, '$1 $2').replace(/\./g, '').replace(/:/g, ' ');
  const out = [];
  for (const p of w.split(/\s+/).filter(Boolean)) {
    if (/^\d+$/.test(p) && +p < 100) out.push(...numWords(+p));
    else if (/^\d+(am|pm)$/.test(p)) { out.push(...numWords(+p.replace(/\D/g, ''))); out.push(p.slice(-2)); }
    else out.push(p.replace(/'/g, ''));
  }
  return out;
}

function align(a, b) { // a, b: token arrays -> map from a index to b index (or -1)
  const n = a.length, m = b.length;
  const D = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = 0; i <= n; i++) D[i][0] = i;
  for (let j = 0; j <= m; j++) D[0][j] = j;
  const sub = (x, y) => (x === y ? 0 : x.slice(0, 4) === y.slice(0, 4) && x.length > 3 ? 0.5 : 1);
  const Df = Array.from({ length: n + 1 }, (_, i) => Float64Array.from(D[i]));
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) Df[i][j] = Math.min(Df[i - 1][j - 1] + sub(a[i - 1], b[j - 1]), Df[i - 1][j] + 1, Df[i][j - 1] + 1);
  const map = new Array(n).fill(-1);
  let i = n, j = m;
  while (i > 0 && j > 0) {
    if (Df[i][j] === Df[i - 1][j - 1] + sub(a[i - 1], b[j - 1])) { if (sub(a[i - 1], b[j - 1]) < 1) map[i - 1] = j - 1; i--; j--; }
    else if (Df[i][j] === Df[i - 1][j] + 1) i--;
    else j--;
  }
  return map;
}

// beats: [{ say }], words: [{ text, start, end }] -> per beat { start, end, wordIdx: [first, last], find(word) -> time }
function alignBeats(beats, words, stripTags) {
  const sTok = [], sBeat = [], sRaw = [];
  beats.forEach((b, bi) => stripTags(b.say).split(/\s+/).filter(Boolean).forEach((w) => tokens(w).forEach((t) => { sTok.push(t); sBeat.push(bi); sRaw.push(w); })));
  const vTok = [], vWord = [];
  words.forEach((w, wi) => tokens(w.text).forEach((t) => { vTok.push(t); vWord.push(wi); }));
  const map = align(sTok, vTok);
  const matched = map.filter((x) => x >= 0).length;
  const out = beats.map(() => ({ first: null, last: null, toks: [] }));
  sTok.forEach((t, k) => { const o = out[sBeat[k]]; o.toks.push({ tok: t, raw: sRaw[k], w: map[k] >= 0 ? vWord[map[k]] : null }); });
  // first/last aligned word per beat; fill gaps from the neighbours
  out.forEach((o) => { const ws = o.toks.map((x) => x.w).filter((x) => x != null); o.first = ws.length ? Math.min(...ws) : null; o.last = ws.length ? Math.max(...ws) : null; });
  for (let i = 0; i < out.length; i++) if (out[i].first == null) {
    const prev = out.slice(0, i).reverse().find((o) => o.last != null), next = out.slice(i + 1).find((o) => o.first != null);
    out[i].first = prev ? Math.min(words.length - 1, prev.last + 1) : 0; out[i].last = next ? Math.max(out[i].first, next.first - 1) : words.length - 1;
  }
  const res = out.map((o) => ({
    start: words[o.first].start, end: words[o.last].end, words: [o.first, o.last],
    find(word) { // time of a script word inside this beat
      const want = tokens(word)[0];
      const hit = o.toks.find((x) => x.tok === want && x.w != null) || o.toks.find((x) => x.tok === want);
      if (!hit) return null;
      if (hit.w != null) return words[hit.w].start;
      const k = o.toks.indexOf(hit), frac = k / Math.max(1, o.toks.length);
      return words[o.first].start + frac * (words[o.last].end - words[o.first].start);
    },
  }));
  res.quality = sTok.length ? matched / sTok.length : 0;
  return res;
}

module.exports = { alignBeats, tokens };
