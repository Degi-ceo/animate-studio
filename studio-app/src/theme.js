// The prism colour system from the approved prototype: music moods drive the aurora, gradients, track colours and
// glow; scenes and moods get colour-coded pills. Catalogue names the prototype did not list get a stable colour
// from the same palette (hash of the name), so every real scene and mood is coloured.
const amb = (a, b, c) => `radial-gradient(ellipse 68% 46% at 20% 8%, ${a}, transparent 65%), radial-gradient(ellipse 52% 40% at 82% 16%, ${b}, transparent 65%), radial-gradient(ellipse 50% 42% at 50% 95%, ${c}, transparent 68%)`;

export const MUSIC_STYLES = {
  bouncy: {
    bar: '#8B5CF6', gradient: 'from-indigo-500 via-violet-500 to-fuchsia-500', glow: 'rgba(139, 92, 246, 0.32)',
    ambient: 'radial-gradient(ellipse 68% 46% at 18% 8%, rgba(124, 58, 237, 0.20), transparent 65%), radial-gradient(ellipse 52% 40% at 84% 16%, rgba(56, 189, 248, 0.14), transparent 65%), radial-gradient(ellipse 50% 42% at 50% 95%, rgba(217, 70, 239, 0.10), transparent 68%)',
    pill: 'bg-violet-500/20 text-violet-200 border-violet-400/40',
    trackBg: 'linear-gradient(90deg, rgba(99,102,241,0.32), rgba(168,85,247,0.32))', trackBorder: 'rgba(167, 139, 250, 0.55)',
  },
  sneaky: {
    bar: '#22D3EE', gradient: 'from-sky-400 via-cyan-400 to-teal-400', glow: 'rgba(34, 211, 238, 0.30)',
    ambient: 'radial-gradient(ellipse 68% 46% at 20% 8%, rgba(14, 165, 233, 0.22), transparent 65%), radial-gradient(ellipse 52% 40% at 82% 18%, rgba(20, 184, 166, 0.15), transparent 65%), radial-gradient(ellipse 50% 42% at 48% 95%, rgba(99, 102, 241, 0.11), transparent 68%)',
    pill: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40',
    trackBg: 'linear-gradient(90deg, rgba(14,165,233,0.32), rgba(45,212,191,0.30))', trackBorder: 'rgba(56, 189, 248, 0.55)',
  },
  tense: {
    bar: '#F43F5E', gradient: 'from-rose-500 via-pink-500 to-orange-500', glow: 'rgba(244, 63, 94, 0.32)',
    ambient: 'radial-gradient(ellipse 68% 46% at 22% 8%, rgba(244, 63, 94, 0.21), transparent 65%), radial-gradient(ellipse 52% 40% at 80% 18%, rgba(217, 70, 239, 0.14), transparent 65%), radial-gradient(ellipse 50% 42% at 50% 95%, rgba(249, 115, 22, 0.10), transparent 68%)',
    pill: 'bg-rose-500/20 text-rose-200 border-rose-400/40',
    trackBg: 'linear-gradient(90deg, rgba(244,63,94,0.34), rgba(236,72,153,0.30))', trackBorder: 'rgba(251, 113, 133, 0.58)',
  },
  sad: {
    bar: '#60A5FA', gradient: 'from-blue-500 via-indigo-400 to-sky-400', glow: 'rgba(96, 165, 250, 0.30)',
    ambient: 'radial-gradient(ellipse 68% 46% at 20% 10%, rgba(59, 130, 246, 0.22), transparent 65%), radial-gradient(ellipse 52% 40% at 80% 18%, rgba(99, 102, 241, 0.16), transparent 65%), radial-gradient(ellipse 50% 42% at 50% 95%, rgba(56, 189, 248, 0.10), transparent 68%)',
    pill: 'bg-blue-500/20 text-blue-200 border-blue-400/40',
    trackBg: 'linear-gradient(90deg, rgba(59,130,246,0.32), rgba(99,102,241,0.30))', trackBorder: 'rgba(96, 165, 250, 0.55)',
  },
  heroic: {
    bar: '#F59E0B', gradient: 'from-amber-400 via-orange-500 to-rose-500', glow: 'rgba(245, 158, 11, 0.32)',
    ambient: 'radial-gradient(ellipse 68% 46% at 20% 8%, rgba(245, 158, 11, 0.20), transparent 65%), radial-gradient(ellipse 52% 40% at 82% 18%, rgba(244, 63, 94, 0.15), transparent 65%), radial-gradient(ellipse 50% 42% at 50% 95%, rgba(139, 92, 246, 0.12), transparent 68%)',
    pill: 'bg-amber-500/20 text-amber-200 border-amber-400/45',
    trackBg: 'linear-gradient(90deg, rgba(245,158,11,0.34), rgba(249,115,22,0.30))', trackBorder: 'rgba(251, 191, 36, 0.58)',
  },
  // the real catalogue has two more moods than the prototype
  sleepy: {
    bar: '#818CF8', gradient: 'from-indigo-400 via-blue-400 to-sky-300', glow: 'rgba(129, 140, 248, 0.30)',
    ambient: amb('rgba(99, 102, 241, 0.20)', 'rgba(56, 189, 248, 0.12)', 'rgba(30, 64, 175, 0.12)'),
    pill: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/40',
    trackBg: 'linear-gradient(90deg, rgba(99,102,241,0.30), rgba(56,189,248,0.24))', trackBorder: 'rgba(129, 140, 248, 0.55)',
  },
  silence: {
    bar: '#94A3B8', gradient: 'from-slate-500 via-slate-400 to-slate-300', glow: 'rgba(148, 163, 184, 0.22)',
    ambient: amb('rgba(100, 116, 139, 0.16)', 'rgba(99, 102, 241, 0.08)', 'rgba(71, 85, 105, 0.10)'),
    pill: 'bg-slate-500/20 text-slate-200 border-slate-400/40',
    trackBg: 'linear-gradient(90deg, rgba(100,116,139,0.20), rgba(71,85,105,0.18))', trackBorder: 'rgba(148, 163, 184, 0.35)',
  },
};
export const musicStyle = (m) => MUSIC_STYLES[m] || MUSIC_STYLES.bouncy;

// the colour families the prototype uses for pills (written out in full so Tailwind sees every class)
const FAM = {
  indigo: { active: 'bg-indigo-500/25 border-indigo-400 text-indigo-100 shadow-[0_0_16px_rgba(99,102,241,0.35)]', dot: '#818CF8' },
  violet: { active: 'bg-violet-500/25 border-violet-400 text-violet-100 shadow-[0_0_16px_rgba(139,92,246,0.35)]', dot: '#A78BFA' },
  teal: { active: 'bg-teal-500/25 border-teal-400 text-teal-100 shadow-[0_0_16px_rgba(20,184,166,0.35)]', dot: '#2DD4BF' },
  sky: { active: 'bg-sky-500/25 border-sky-400 text-sky-100 shadow-[0_0_16px_rgba(14,165,233,0.35)]', dot: '#38BDF8' },
  rose: { active: 'bg-rose-500/25 border-rose-400 text-rose-100 shadow-[0_0_16px_rgba(244,63,94,0.4)]', dot: '#FB7185' },
  emerald: { active: 'bg-emerald-500/25 border-emerald-400 text-emerald-100 shadow-[0_0_16px_rgba(16,185,129,0.35)]', dot: '#34D399' },
  cyan: { active: 'bg-cyan-500/25 border-cyan-400 text-cyan-100 shadow-[0_0_16px_rgba(6,182,212,0.35)]', dot: '#22D3EE' },
  amber: { active: 'bg-amber-500/25 border-amber-400 text-amber-100 shadow-[0_0_14px_rgba(245,158,11,0.3)]', dot: '#FBBF24' },
  fuchsia: { active: 'bg-fuchsia-500/25 border-fuchsia-400 text-fuchsia-100 shadow-[0_0_14px_rgba(217,70,239,0.3)]', dot: '#E879F9' },
  slate: { active: 'bg-slate-500/25 border-slate-300/60 text-white', dot: '#94A3B8' },
};
const PALETTE = ['indigo', 'violet', 'teal', 'sky', 'rose', 'emerald', 'cyan', 'amber', 'fuchsia'];
export const hash = (s) => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

export const SCENE_COLORS = { bed: FAM.indigo, bedEmpty: FAM.indigo, sofa: FAM.violet, cat: FAM.teal, desk: FAM.sky, void: FAM.rose, outside: FAM.emerald, rooftop: FAM.emerald, twoShot: FAM.cyan, kitchen: FAM.amber, fridgeInside: FAM.cyan, tvBack: FAM.violet, tvScreen: FAM.sky, tvRemote: FAM.fuchsia, birds: FAM.teal, card: FAM.fuchsia, flop: FAM.rose, stand: FAM.indigo, insert: FAM.amber };
export const MOOD_COLORS = {
  neutral: FAM.slate, happy: FAM.emerald, smug: FAM.amber, shocked: FAM.rose, dead: FAM.indigo, tired: FAM.sky, nervous: FAM.fuchsia,
  excited: FAM.violet, angry: FAM.rose, annoyed: FAM.amber, sad: FAM.sky, crying: FAM.sky, panic: FAM.rose, suspicious: FAM.teal,
  dreamy: FAM.fuchsia, embarrassed: FAM.rose, proud: FAM.amber, sleepy: FAM.indigo, chewing: FAM.emerald, yawning: FAM.indigo,
};
export const sceneColor = (s) => SCENE_COLORS[s] || FAM[PALETTE[hash(s) % PALETTE.length]];
export const moodColor = (m) => MOOD_COLORS[m] || FAM[PALETTE[hash(m) % PALETTE.length]];

// the accent bar on top of a library card
const ACCENTS = ['from-indigo-500 via-violet-500 to-fuchsia-500', 'from-sky-400 via-cyan-400 to-teal-400', 'from-amber-400 via-orange-500 to-rose-500', 'from-emerald-400 via-teal-400 to-cyan-400', 'from-rose-500 via-pink-500 to-orange-500', 'from-violet-500 via-fuchsia-500 to-pink-500'];
export const accentFor = (slug) => ACCENTS[hash(slug) % ACCENTS.length];

// the music mood a beat plays under: its own, else the last one set before it
export function musicOf(beats, i) {
  for (let k = Math.min(i, beats.length - 1); k >= 0; k--) if (beats[k] && beats[k].music) return beats[k].music;
  return 'bouncy';
}

// one lucide icon name per scene, for the scene pills
export const SCENE_ICON = { sofa: 'Sofa', stand: 'User', tvBack: 'Tv', tvScreen: 'Monitor', tvRemote: 'Smartphone', kitchen: 'CookingPot', fridgeInside: 'Refrigerator', bed: 'Bed', bedEmpty: 'BedDouble', flop: 'Armchair', cat: 'Cat', birds: 'Bird', twoShot: 'Users', void: 'Moon', card: 'Image', desk: 'Laptop', outside: 'Trees', insert: 'Layers', rooftop: 'Building2' };
