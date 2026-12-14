// VOICE: the narration -> voice/vo.mp3 (ElevenLabs text-to-speech) -> voice/words.json (ElevenLabs
// speech-to-text: when every word is actually said). Timing comes from the real audio, so any voice model
// and any audio tags work. Bring your own recording instead with --audio file.mp3 [--words words.json].
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const E = require('../lib/episode');

const API = 'https://api.elevenlabs.io/v1';
const DEFAULT_VOICE = process.env.ELEVEN_VOICE_ID || 'UtGFWdNXV0N2DR9uhOQX'; // "Elliot - Young British Narrator"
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
  const vo = path.join(dir, 'vo.mp3'), wf = path.join(dir, 'words.json');
  const own = ctx.opts.audio;
  if (own) { // a recording you made
    spawnSync(process.env.FFMPEG || 'ffmpeg', ['-v', 'error', '-y', '-i', own, '-ar', '44100', '-b:a', '128k', vo]);
    if (ctx.opts.words) fs.copyFileSync(ctx.opts.words, wf);
  } else if (fs.existsSync(vo) && !ctx.opts.revoice) {
    ctx.log('voice/vo.mp3 exists: keeping it (pass --revoice for a new take)');
  } else {
    const v = ep.voice || {};
    const parts = chunks(ep);
    ctx.log(`ElevenLabs is reading ${parts.length} part(s) with voice ${v.name || v.id || DEFAULT_VOICE} (${v.model || TTS_MODEL})…`);
    const files = [];
    for (let i = 0; i < parts.length; i++) { const f = path.join(dir, `part${i}.mp3`); fs.writeFileSync(f, await tts(parts[i], v.id || DEFAULT_VOICE, v.model || TTS_MODEL, v.settings)); files.push(f); }
    if (files.length === 1) fs.renameSync(files[0], vo);
    else {
      const list = path.join(dir, 'parts.txt'); fs.writeFileSync(list, files.map((f) => `file '${f}'`).join('\n'));
      const r = spawnSync(process.env.FFMPEG || 'ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', vo]);
      if (r.status !== 0) throw new Error('could not join the voice parts');
    }
    fs.rmSync(wf, { force: true });
  }
  if (!fs.existsSync(wf) || ctx.opts.retime) {
    ctx.log('transcribing the voiceover for word timings…');
    const words = await stt(vo, ep.language);
    fs.writeFileSync(wf, JSON.stringify(words));
  }
  const words = JSON.parse(fs.readFileSync(wf, 'utf8'));
  ctx.log(`voice: ${words.length} words, ${words.length ? words[words.length - 1].end.toFixed(1) : 0} s`);
}

module.exports = { run };
