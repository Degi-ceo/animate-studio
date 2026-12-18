// VOICE: the narration -> voice/vo.mp3 (ElevenLabs text-to-speech) -> voice/words.json (ElevenLabs
// speech-to-text: when every word is actually said). Timing comes from the real audio, so any voice model
// and any audio tags work. Bring your own recording instead with --audio file.mp3 [--words words.json].
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const E = require('../lib/episode');
const T = require('../lib/tighten');
const { alignBeats } = require('../lib/align');
const G = require('../lib/gate');

const API = 'https://api.elevenlabs.io/v1';
const ELLIOT = require('../lib/config').ELLIOT; // "Elliot - Young British Narrator"
// the episode's own voice wins; then ELEVEN_VOICE_ID, then the voice picked in Settings (studio.config.json), then Elliot
const defaultVoice = () => process.env.ELEVEN_VOICE_ID || require('../lib/config').read().voiceId || ELLIOT;
const TTS_MODEL = process.env.ELEVEN_MODEL || 'eleven_v3';
const STT_MODEL = process.env.ELEVEN_STT_MODEL || 'scribe_v1';

function key() {
  const k = process.env.ELEVENLABS_API_KEY || process.env.XI_API_KEY;
  if (!k) throw new Error('set ELEVENLABS_API_KEY (or pass --audio your.mp3 to use your own recording)');
  return k;
}

async function tts(text, voiceId, model, settings) {
  const r = await fetch(`${API}/text-to-speech/${voiceId}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': key(), 'content-type': 'application/json', accept: 'audio/mpeg' },
    body: JSON.stringify(Object.assign({ text, model_id: model }, settings ? { voice_settings: settings } : {})),
  });
  if (!r.ok) throw new Error(`ElevenLabs TTS ${r.status}: ${(await r.text()).slice(0, 400)}`);
  return Buffer.from(await r.arrayBuffer());
}

async function stt(file, language) {
  const fd = new FormData();
  fd.append('model_id', STT_MODEL);
  fd.append('timestamps_granularity', 'word');
  if (language) fd.append('language_code', language);
  fd.append('file', new Blob([fs.readFileSync(file)], { type: 'audio/mpeg' }), path.basename(file));
  const r = await fetch(`${API}/speech-to-text`, { method: 'POST', headers: { 'xi-api-key': key() }, body: fd });
  if (!r.ok) throw new Error(`ElevenLabs speech-to-text ${r.status}: ${(await r.text()).slice(0, 400)}`);
  const j = await r.json();
  return (j.words || []).filter((w) => w.type === 'word' && !/^\[.*\]$/.test(w.text)).map((w) => ({ text: w.text, start: w.start, end: w.end }));
}

// long scripts go out in chunks of whole beats, then get joined
function chunks(ep, max = 2400) {
  const out = []; let cur = '';
  for (const b of ep.beats) { const s = b.say.trim(); if (cur && (cur + ' ' + s).length > max) { out.push(cur); cur = s; } else cur = cur ? cur + ' ' + s : s; }
  if (cur) out.push(cur);
  return out;
}

async function run(ctx) {
  const ep = E.normalize(JSON.parse(fs.readFileSync(ctx.file('episode.json'), 'utf8')));
  const dir = ctx.file('voice'); fs.mkdirSync(dir, { recursive: true });
  // the original take is the source of truth: vo.raw.mp3 + words.raw.json. vo.mp3 + words.json are always
  // made from it (pauses shortened, tempo), so re-running this stage never speeds the voice up twice.
  const vo = path.join(dir, 'vo.raw.mp3'), wf = path.join(dir, 'words.raw.json');
  const outVo = path.join(dir, 'vo.mp3'), outW = path.join(dir, 'words.json');
  if (!fs.existsSync(vo) && fs.existsSync(outVo) && !ctx.opts.audio && !ctx.opts.revoice) { // older episodes: adopt the take
    fs.renameSync(outVo, vo);
    if (fs.existsSync(outW) && !fs.existsSync(wf)) fs.renameSync(outW, wf);
    ctx.log('kept the original take as voice/vo.raw.mp3 + words.raw.json');
  }
  const own = ctx.opts.audio;
  if (own) { // a recording you made
    ctx.freshTake = true;
    spawnSync(process.env.FFMPEG || 'ffmpeg', ['-v', 'error', '-y', '-i', own, '-ar', '44100', '-b:a', '128k', vo]);
    if (ctx.opts.words) fs.copyFileSync(ctx.opts.words, wf);
  } else if (fs.existsSync(vo) && !ctx.opts.revoice) {
    ctx.log('voice/vo.raw.mp3 exists: keeping it (pass --revoice for a new take)');
  } else {
    G.assertReady(ctx, JSON.parse(fs.readFileSync(ctx.file('episode.json'), 'utf8'))); // the hard gate: no credit on a broken script
    ctx.freshTake = true; // a new episode's first take (or --revoice): the plan stage may run by itself
    const v = ep.voice || {};
    const parts = chunks(ep);
    ctx.log(`ElevenLabs is reading ${parts.length} part(s) with voice ${v.name || v.id || defaultVoice()} (${v.model || TTS_MODEL})…`);
    const files = [];
    for (let i = 0; i < parts.length; i++) { const f = path.join(dir, `part${i}.mp3`); fs.writeFileSync(f, await tts(parts[i], v.id || defaultVoice(), v.model || TTS_MODEL, v.settings)); files.push(f); }
    if (files.length === 1) fs.renameSync(files[0], vo);
    else {
      const list = path.join(dir, 'parts.txt'); fs.writeFileSync(list, files.map((f) => `file '${f}'`).join('\n'));
      const r = spawnSync(process.env.FFMPEG || 'ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', vo]);
      if (r.status !== 0) throw new Error('could not join the voice parts');
    }
    fs.rmSync(wf, { force: true });
  }
  if (!fs.existsSync(wf) || ctx.opts.retime) {
    if (!own) G.assertReady(ctx, JSON.parse(fs.readFileSync(ctx.file('episode.json'), 'utf8')));
    ctx.log('transcribing the voiceover for word timings…');
    const words = await stt(vo, ep.language);
    fs.writeFileSync(wf, JSON.stringify(words));
  }
  const words = JSON.parse(fs.readFileSync(wf, 'utf8'));
  const opt = T.options(ep.voice);
  const beats = alignBeats(ep.beats, words, E.stripTags).map((a, i) => ({ words: a.words, pause: !!ep.beats[i].pause }));
  const r = T.tighten(T.decode(vo), words, beats, opt);
  T.encode(r.pcm, outVo, opt.tempo);
  fs.writeFileSync(outW, JSON.stringify(r.words));
  fs.writeFileSync(path.join(dir, 'tighten.json'), JSON.stringify({ tempo: opt.tempo, gaps: opt.gaps, removed: +r.removed.toFixed(3), snapped: r.snapped, cuts: r.cuts.map(([a, b]) => [+a.toFixed(3), +b.toFixed(3)]) }, null, 1));
  const was = words.length ? words[words.length - 1].end : 0, now = r.words.length ? r.words[r.words.length - 1].end : 0;
  ctx.log(`voice: ${words.length} words, ${was.toFixed(1)} s → ${now.toFixed(1)} s (pauses −${r.removed.toFixed(1)} s, ${r.snapped} word starts snapped to their sound, tempo ×${opt.tempo})`);
}

module.exports = { run };
