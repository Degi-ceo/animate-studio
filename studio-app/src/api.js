import { useEffect, useRef, useState, useCallback } from 'react';

async function call(method, url, body) {
  const r = await fetch(url, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `${r.status}`);
  return j;
}
export const api = {
  get: (u) => call('GET', u),
  post: (u, b = {}) => call('POST', u, b),
  put: (u, b) => call('PUT', u, b),
};

// one EventSource for the whole app; components subscribe to the event types they care about
const subs = new Set();
let es = null;
function connect() {
  if (es) return;
  es = new EventSource('/api/events');
  for (const type of ['job', 'log', 'episode', 'episodes', 'ideas']) es.addEventListener(type, (e) => { const d = JSON.parse(e.data); for (const fn of subs) fn(type, d); });
  es.onerror = () => { es.close(); es = null; setTimeout(connect, 2000); };
}
export function useEvents(fn) {
  const ref = useRef(fn); ref.current = fn;
  useEffect(() => { connect(); const h = (t, d) => ref.current(t, d); subs.add(h); return () => subs.delete(h); }, []);
}

// GET url, refetched on demand and whenever `deps` change
export function useData(url, deps = []) {
  const [data, setData] = useState(null), [error, setError] = useState(null);
  const reload = useCallback(() => { if (!url) return; api.get(url).then((d) => { setData(d); setError(null); }, (e) => setError(e.message)); }, [url]);
  useEffect(reload, [reload, ...deps]);
  return [data, reload, error, setData];
}

export const FORMATS = [['9:16', 'Vertical 9:16 (TikTok, Reels, Shorts)'], ['16:9', 'Landscape 16:9 (YouTube)']];
export const STAGE_LABEL = { write: 'Script', voice: 'Voiceover', plan: 'Direction', score: 'Edit', sound: 'Sound', render: 'Render', qa: 'QA' };
export const STATUS_LABEL = { done: 'done', stale: 'out of date', todo: 'to do', skipped: 'skipped' };
export const ago = (ms) => { if (!ms) return ''; const s = (Date.now() - ms) / 1000; return s < 90 ? 'just now' : s < 5400 ? `${Math.round(s / 60)} min ago` : s < 129600 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} days ago`; };

// every step a job can walk through (pipeline + autopilot), with its cost from /api/stages
export const STEP_LABEL = { ideate: 'Idea', write: 'Script', check: 'Gate', voice: 'Voice', plan: 'Plan', score: 'Score', sound: 'Sound', render: 'Render', qa: 'QA', shotsheet: 'Shotsheet', post: 'Post' };
export const PAID_STEPS = new Set(['ideate', 'write', 'voice', 'plan']);
export const mmss = (s) => (s == null ? '–' : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`);
export const ACTIVE = (j) => j && (j.status === 'running' || j.status === 'queued');

// the Settings drawer is mounted once (main.jsx); anything can open it (the API pills, the health card)
export const openSettings = () => window.dispatchEvent(new Event('open-settings'));
// + New (the dock) opens the New Episode drawer; the studio tints the aurora with the current beat's music mood
export const openNew = () => window.dispatchEvent(new Event('open-new'));
export const setAurora = (mood) => window.dispatchEvent(new CustomEvent('aurora', { detail: mood }));
