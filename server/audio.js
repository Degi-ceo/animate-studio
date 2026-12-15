// Audio Manager: the samples the sound stage prefers over its synthesized sounds (assets/audio/music/<mood>,
// assets/audio/sfx/<name>). Lists every catalogue sound as CC0 sample / custom upload / synth, takes an upload
// (normalized with ffmpeg the same way as the CC0 set: 44.1 kHz, leading silence under -50 dB trimmed, peak
// -1 dBFS; music → MP3 192 kbps, sfx → 16-bit WAV), keeps SOURCES.md in step and reverts a sound to its synth.
// ANIMATE_AUDIO_DIR points it at another folder (the tests use a temp copy).
const fs = require('fs'), path = require('path'), os = require('os'), { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const dir = () => process.env.ANIMATE_AUDIO_DIR || path.join(ROOT, 'assets', 'audio');
const FF = () => process.env.FFMPEG || 'ffmpeg', FP = () => process.env.FFPROBE || 'ffprobe';
const EXTS = ['.wav', '.mp3'];
const MAX_BYTES = 25 * 1024 * 1024;
const CUSTOM_HEAD = '## Custom uploads (Audio Manager)';
const err = (status, msg) => Object.assign(new Error(msg), { status });

function catalogue() {
  const C = require('../pipeline/catalog'); C.reload();
  const k = (x) => (Array.isArray(x) ? x : Object.keys(x || {}));
  return { music: k(C.MUSIC).filter((m) => m !== 'silence'), sfx: k(C.SFX) };
}
function check(kind, name) {
  const cat = catalogue();
  if (!cat[kind]) throw err(400, 'kind: music or sfx');
  if (!cat[kind].includes(name)) throw err(400, `${kind} "${name}" is not in the catalogue (${cat[kind].join(', ')})`);
}
const fileOf = (kind, name) => EXTS.map((e) => path.join(dir(), kind, name + e)).find((f) => fs.existsSync(f)) || null;

// SOURCES.md: which files are CC0 samples (a row in the music/ or sfx/ tables) and which were uploaded here
function sources() {
  const f = path.join(dir(), 'SOURCES.md');
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
}
function rowFor(md, kind, file) {
  const lines = md.split('\n'); let section = null;
  for (const l of lines) {
    if (/^## /.test(l)) section = l.startsWith(CUSTOM_HEAD) ? 'custom' : /^## music\//.test(l) ? 'music' : /^## sfx\//.test(l) ? 'sfx' : 'other';
    const m = /^\| `([^`]+)` \|(.*)\|\s*$/.exec(l);
    if (!m) continue;
    const name = m[1].replace(/^(music|sfx)\//, '');
    if (name !== file) continue;
    if (section === 'custom' && !m[1].startsWith(kind + '/')) continue;
    if (section !== 'custom' && section !== kind) continue;
    const cells = m[2].split('|').map((c) => c.trim());
    return section === 'custom' ? { source: 'custom', original: cells[0], uploaded: cells[1] } : { source: 'cc0', page: cells[0], author: cells[1], notes: cells[3] || '' };
  }
  return null;
}
// drop every row about this file (CC0 table or custom table), optionally add a custom row
function writeSources(kind, file, custom) {
  const f = path.join(dir(), 'SOURCES.md');
  let md = sources();
  const keep = md.split('\n').filter((l) => {
    const m = /^\| `([^`]+)` \|/.exec(l);
    if (!m) return true;
    const base = (x) => x.replace(/\.(wav|mp3)$/, '');
    const isCustom = m[1].includes('/');
    return isCustom ? base(m[1]) !== `${kind}/${base(file)}` : !(base(m[1]) === base(file) && sectionOf(md, l) === kind);
  });
  md = keep.join('\n');
  if (custom) {
    if (!md.includes(CUSTOM_HEAD)) md = md.replace(/\s*$/, '\n\n') + `${CUSTOM_HEAD}\n\nUploaded in the studio app and normalized by the server: 44.1 kHz, leading silence under -50 dB trimmed, peak -1 dBFS\n(music: MP3 192 kbps, at most 60 s with a 2 s fade-out; sfx: 16-bit WAV, at most 6 s). Licence: the uploader's responsibility (CC0 or\nroyalty-free for commercial use). "Revert to synth" in the app deletes the file and its row.\n\n| file | original upload | uploaded | length |\n|---|---|---|---|\n`;
    const row = `| \`${kind}/${file}\` | ${custom.original.replace(/\|/g, '/')} | ${custom.uploaded} | ${custom.length} |`;
    const lines = md.split('\n'), h = lines.findIndex((l) => l.startsWith(CUSTOM_HEAD));
    let i = h + 1; while (i < lines.length && !/^\|---/.test(lines[i])) i++;
    while (i + 1 < lines.length && /^\| `/.test(lines[i + 1])) i++;
    lines.splice(i + 1, 0, row); md = lines.join('\n');
  }
  fs.writeFileSync(f, md.replace(/\n{3,}/g, '\n\n'));
}
function sectionOf(md, line) {
  let section = null;
  for (const l of md.split('\n')) { if (/^## /.test(l)) section = /^## music\//.test(l) ? 'music' : /^## sfx\//.test(l) ? 'sfx' : 'other'; if (l === line) return section; }
  return null;
}

function probe(f) {
  const r = spawnSync(FP(), ['-v', 'error', '-show_entries', 'stream=codec_type,sample_rate,channels,sample_fmt,codec_name:format=duration', '-of', 'json', f], { encoding: 'utf8' });
  if (r.status !== 0) return null;
  try { const j = JSON.parse(r.stdout), a = (j.streams || []).find((s) => s.codec_type === 'audio'); return a ? { duration: +(+j.format.duration).toFixed(2), rate: +a.sample_rate, channels: a.channels, codec: a.codec_name } : null; } catch (e) { return null; }
}
function peak(f, extra = []) {
  const r = spawnSync(FF(), ['-hide_banner', '-nostats', '-i', f, ...extra, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' });
  const m = /max_volume: (-?[\d.]+) dB/.exec(r.stderr || '');
  return m ? +m[1] : null;
}

// what the README says each sound is for
function usedFor() {
  const f = path.join(ROOT, 'assets', 'audio', 'README.md'), out = {};
  if (!fs.existsSync(f)) return out;
  for (const l of fs.readFileSync(f, 'utf8').split('\n')) { const m = /^\| `(music|sfx)\/(\w+)\.\w+` \| (.+?) \|$/.exec(l); if (m) out[`${m[1]}/${m[2]}`] = m[3]; }
  return out;
}

const cache = new Map();
function list() {
  const cat = catalogue(), md = sources(), use = usedFor(), out = { music: [], sfx: [] };
  for (const kind of ['music', 'sfx']) {
    for (const name of cat[kind]) {
      const f = fileOf(kind, name);
      let info = { kind, name, usedFor: use[`${kind}/${name}`] || '', source: 'synth', file: null };
      if (f) {
        const st = fs.statSync(f), key = `${f}:${st.mtimeMs}:${st.size}`;
        if (!cache.has(key)) cache.set(key, probe(f) || {});
        const row = rowFor(md, kind, path.basename(f));
        info = { ...info, ...cache.get(key), source: row ? row.source : 'custom', file: path.basename(f), size: st.size, url: `/api/audio/${kind}/${name}/file?v=${Math.round(st.mtimeMs)}`, credit: row && row.source === 'cc0' ? { page: row.page, author: row.author } : null, original: row && row.original };
      }
      out[kind].push(info);
    }
  }
  const all = [...out.music, ...out.sfx];
  out.counts = { cc0: all.filter((x) => x.source === 'cc0').length, custom: all.filter((x) => x.source === 'custom').length, synth: all.filter((x) => x.source === 'synth').length };
  return out;
}

// an uploaded file (raw bytes) → normalized sample in place of the synth (or the CC0 sample)
function upload(kind, name, bytes, filename) {
  check(kind, name);
  const ext = path.extname(String(filename || '')).toLowerCase();
  if (!EXTS.includes(ext)) throw err(415, 'only .mp3 or .wav files');
  if (!bytes || !bytes.length) throw err(400, 'empty file');
  if (bytes.length > MAX_BYTES) throw err(413, 'file too large (25 MB max)');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'audio-up-')), src = path.join(tmp, 'in' + ext);
  try {
    fs.writeFileSync(src, bytes);
    const p = probe(src);
    if (!p || !(p.duration > 0.02)) throw err(422, 'not a readable audio file');
    const music = kind === 'music', cap = music ? 60 : 6;
    // 1) trim the leading silence, cap the length (+ fade out), 44.1 kHz; 2) measure the peak; 3) gain to -1 dBFS
    const mid = path.join(tmp, 'mid.wav');
    const af = [`silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0`, `atrim=0:${cap}`, 'asetpts=N/SR/TB'];
    let r = spawnSync(FF(), ['-v', 'error', '-y', '-i', src, '-af', af.join(','), '-ar', '44100', '-c:a', 'pcm_f32le', mid], { encoding: 'utf8' });
    if (r.status !== 0 || !fs.existsSync(mid)) throw err(422, `ffmpeg could not read it: ${(r.stderr || '').trim().split('\n').pop()}`);
    const len = (probe(mid) || {}).duration || 0;
    if (len < 0.02) throw err(422, 'the file is silent (nothing above -50 dB)');
    const max = peak(mid);
    if (max == null || max < -90) throw err(422, 'the file is silent');
    const gain = (-1 - max).toFixed(2);
    const fade = len > cap - 0.05 ? [`afade=t=out:st=${Math.max(0, len - (music ? 2 : 0.15)).toFixed(2)}:d=${music ? 2 : 0.15}`] : [];
    const outExt = music ? '.mp3' : '.wav', out = path.join(dir(), kind, name + outExt), part = out + '.part';
    fs.mkdirSync(path.dirname(out), { recursive: true });
    const codec = music ? ['-c:a', 'libmp3lame', '-b:a', '192k', '-f', 'mp3'] : ['-c:a', 'pcm_s16le', '-f', 'wav'];
    r = spawnSync(FF(), ['-v', 'error', '-y', '-i', mid, '-af', [...fade, `volume=${gain}dB`, 'alimiter=limit=0.891:level=false:attack=1:release=20'].join(','), '-ar', '44100', ...codec, part], { encoding: 'utf8' });
    if (r.status !== 0) { fs.rmSync(part, { force: true }); throw err(500, `ffmpeg failed: ${(r.stderr || '').trim().split('\n').pop()}`); }
    for (const e of EXTS) { const f = path.join(dir(), kind, name + e); if (f !== out) fs.rmSync(f, { force: true }); }
    fs.renameSync(part, out);
    const done = probe(out) || {};
    writeSources(kind, name + outExt, { original: path.basename(String(filename)), uploaded: new Date().toISOString().slice(0, 10), length: `${(done.duration || len).toFixed(2)} s` });
    return { ok: true, kind, name, file: name + outExt, duration: done.duration, rate: done.rate, peak: peak(out), trimmed: +(p.duration - len).toFixed(2) };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

// back to the synthesized sound: delete the file and its SOURCES.md row
function revert(kind, name) {
  check(kind, name);
  const f = fileOf(kind, name);
  if (!f) throw err(404, `${kind}/${name} is already synthesized`);
  fs.rmSync(f, { force: true });
  writeSources(kind, path.basename(f), null);
  return { ok: true, kind, name, source: 'synth' };
}

function fileFor(kind, name) { check(kind, name); return fileOf(kind, name); }

module.exports = { list, upload, revert, fileFor, catalogue, dir, MAX_BYTES, probe, peak };
