// Shared building blocks in the prism style: Lucide icons, status dots, the PAID tag, spectrum bars,
// gradient pill switches, a glass popover menu and the toast.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Activity, AlertTriangle, Armchair, ArrowLeft, ArrowRight, AudioLines, Bed, BedDouble, Bird, Building2, Cat, Check, CheckCircle2, ChevronDown,
  ChevronRight, Circle, Clapperboard, CookingPot, Copy, Download, ExternalLink, FileText, Film, Image, Keyboard, Laptop, Layers, LayoutGrid,
  ListOrdered, Mic, Monitor, Moon, MoreHorizontal, Music, Pause, PenLine, Play, Plus, Refrigerator, RefreshCw, RotateCcw, Save, Search, Settings,
  ShieldCheck, SkipBack, SkipForward, SlidersHorizontal, Smartphone, Sofa, Sparkles, Square, Trees, Tv, Upload, User, Users, Wand2, WifiOff, Wrench, X, Zap,
} from 'lucide-react';
const L = {
  Activity, AlertTriangle, Armchair, ArrowLeft, ArrowRight, AudioLines, Bed, BedDouble, Bird, Building2, Cat, Check, CheckCircle2, ChevronDown,
  ChevronRight, Circle, Clapperboard, CookingPot, Copy, Download, ExternalLink, FileText, Film, Image, Keyboard, Laptop, Layers, LayoutGrid,
  ListOrdered, Mic, Monitor, Moon, MoreHorizontal, Music, Pause, PenLine, Play, Plus, Refrigerator, RefreshCw, RotateCcw, Save, Search, Settings,
  ShieldCheck, SkipBack, SkipForward, SlidersHorizontal, Smartphone, Sofa, Sparkles, Square, Trees, Tv, Upload, User, Users, Wand2, WifiOff, Wrench, X, Zap,
};

// <Icon name="Play" size={14} />: one icon set, one stroke
export function Icon({ name, size = 16, className = '', ...rest }) {
  const C = L[name] || L.Circle;
  return <C size={size} strokeWidth={1.9} className={`shrink-0 ${className}`} aria-hidden="true" {...rest} />;
}

const DOT = {
  ok: 'bg-emerald-400 shadow-[0_0_8px_#34D399]', warn: 'bg-amber-400 shadow-[0_0_8px_#FBBF24]', bad: 'bg-rose-400 shadow-[0_0_8px_#FB7185]',
  live: 'bg-cyan-400 shadow-[0_0_10px_#22D3EE] animate-pulse', muted: 'bg-slate-500', faint: 'bg-white/15',
};
export const Dot = ({ tone = 'faint', title, className = '' }) => <span title={title} className={`inline-block w-2 h-2 rounded-full shrink-0 ${DOT[tone] || DOT.faint} ${className}`} />;

export const PaidTag = ({ label = 'PAID', title = 'Calls a paid API (Claude and/or ElevenLabs) after a confirmation' }) => (
  <span title={title} className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-200 border border-amber-400/35 leading-none">{label}</span>
);

export function SpectrumBars({ active = false, color = '#22D3EE', count = 10, height = 16 }) {
  const heights = [38, 72, 54, 96, 62, 84, 44, 90, 58, 70, 48, 80];
  return (
    <div className="inline-flex items-end gap-[2.5px]" style={{ height }}>
      {Array.from({ length: count }).map((_, i) => (
        <span key={i} className={`w-[3px] rounded-full transition-all duration-200 ${active ? 'spectrum-bar' : ''}`}
          style={{ height: active ? `${heights[i % heights.length]}%` : `${24 + (i % 4) * 14}%`, backgroundColor: active ? color : 'rgba(148, 163, 184, 0.25)', boxShadow: active ? `0 0 8px ${color}` : 'none', animationDelay: `${(i * 0.09).toFixed(2)}s` }} />
      ))}
    </div>
  );
}

// a rounded pill switch; items: [key, label, count?, disabled?, title?]. tone: violet (default) | cyan
// Left/Right (and Home/End) walk a tablist the way screen-reader users expect
export function arrows(e) {
  const keys = { ArrowRight: 1, ArrowLeft: -1, Home: 'first', End: 'last' };
  if (!(e.key in keys)) return;
  const tabs = [...e.currentTarget.querySelectorAll('[role=tab]:not([disabled])')], i = tabs.indexOf(document.activeElement);
  if (i < 0) return;
  e.preventDefault();
  const k = keys[e.key], n = k === 'first' ? 0 : k === 'last' ? tabs.length - 1 : (i + k + tabs.length) % tabs.length;
  tabs[n].focus(); tabs[n].click();
}
export function Pills({ items, value, onChange, tone = 'violet', size = 'md', className = '', mono }) {
  const on = tone === 'cyan' ? 'bg-cyan-400 text-[#07080F] font-bold shadow-[0_0_12px_rgba(34,211,238,0.5)]' : 'bg-gradient-to-r from-indigo-500 to-violet-500 text-white font-semibold shadow-sm';
  const pad = size === 'sm' ? 'px-2.5 py-1 rounded-lg' : 'px-3.5 py-1 rounded-full';
  return (
    <div role="tablist" onKeyDown={arrows} className={`inline-flex p-1 ${size === 'sm' ? 'p-0.5 rounded-xl bg-black/50' : 'rounded-full bg-[#111528]/90'} border border-white/[0.10] text-xs ${mono ? 'font-mono' : ''} ${className}`}>
      {items.map(([k, l, n, off, t]) => (
        <button key={k} role="tab" aria-selected={value === k} disabled={off} title={t} onClick={() => onChange(k)}
          className={`${pad} transition whitespace-nowrap disabled:opacity-35 ${value === k ? on : 'text-slate-400 hover:text-white'}`}>
          {l}{n != null && <span className="ml-1 opacity-85 font-mono">({n})</span>}
        </button>
      ))}
    </div>
  );
}

// a button that opens a glass popover; a click outside, Esc or picking an item closes it
export function Menu({ label, name, className = 'btn', align = 'right', up, title, disabled, children, width = 240 }) {
  const [open, setOpen] = useState(false), ref = useRef(null), btn = useRef(null);
  const pop = useRef(null), [dx, setDx] = useState(0);
  // keep the popover on screen (a card's menu at a phone's left edge would open past it)
  useLayoutEffect(() => {
    if (!open || !pop.current) { setDx(0); return; }
    const r = pop.current.getBoundingClientRect(), W = document.documentElement.clientWidth;
    setDx(r.left < 8 ? 8 - r.left : r.right > W - 8 ? W - 8 - r.right : 0);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const items = () => [...ref.current.querySelectorAll('[role=menuitem]:not([disabled])')];
    const f = items()[0]; if (f) f.focus({ preventScroll: true });
    const down = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const key = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); btn.current && btn.current.focus(); return; }
      if (e.key === 'Tab') { btn.current && btn.current.focus(); setOpen(false); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const l = items(); if (!l.length) return;
      e.preventDefault();
      const i = l.indexOf(document.activeElement), n = e.key === 'ArrowDown' ? (i + 1) % l.length : (i - 1 + l.length) % l.length;
      l[n].focus();
    };
    addEventListener('mousedown', down); addEventListener('keydown', key);
    return () => { removeEventListener('mousedown', down); removeEventListener('keydown', key); };
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      <button ref={btn} className={className} title={title} aria-label={name || (typeof label === 'string' ? undefined : title)} disabled={disabled} aria-haspopup="menu" aria-expanded={open} onClick={(e) => { e.stopPropagation(); setOpen(!open); }}>{label}</button>
      {open && (
        <div ref={pop} role="menu" style={{ width: `min(${width}px, calc(100vw - 16px))`, transform: dx ? `translateX(${dx}px)` : undefined }} onClick={(e) => { e.stopPropagation(); if (e.target.closest('[data-close]')) { btn.current && btn.current.focus({ preventScroll: true }); setOpen(false); } }}
          className={`absolute z-50 ${align === 'left' ? 'left-0' : 'right-0'} ${up ? 'bottom-full mb-2' : 'top-full mt-2'} p-1.5 rounded-2xl bg-[#101324]/95 backdrop-blur-2xl border border-white/[0.12] shadow-[0_18px_50px_rgba(0,0,0,0.8)]`}>
          {typeof children === 'function' ? children(() => setOpen(false)) : children}
        </div>
      )}
    </div>
  );
}

export function MenuItem({ onClick, href, download, disabled, paid, dot, hint, on, children, title }) {
  const cls = `w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-left transition ${on ? 'bg-white/[0.10] text-white' : 'text-slate-200 hover:bg-white/[0.07] hover:text-white'} ${disabled ? 'opacity-40 pointer-events-none' : ''}`;
  const inner = <>{dot && <Dot tone={dot} />}<span className="flex-1 min-w-0 flex items-center gap-2 truncate">{children}</span>{hint && <span className="font-mono text-[10px] text-slate-400">{hint}</span>}{paid && <PaidTag />}</>;
  if (href) return <a className={cls} role="menuitem" data-close href={href} download={download} title={title}>{inner}</a>;
  return <button className={cls} role="menuitem" data-close disabled={disabled} onClick={onClick} title={title}>{inner}</button>;
}
export const MenuSep = ({ label }) => <div className="my-1 mx-2 border-t border-white/[0.08] pt-1.5 text-[10px] font-mono uppercase text-slate-400">{label}</div>;

export function Toast({ text, tone = 'ok' }) {
  if (!text) return null;
  return (
    <div role="status" aria-live="polite" className={`fixed bottom-24 right-6 z-[60] px-4 py-2.5 rounded-2xl bg-[#111528]/95 border ${tone === 'bad' ? 'border-rose-400/40' : 'border-emerald-400/35'} text-xs text-white shadow-[0_12px_36px_rgba(0,0,0,0.8)] flex items-center gap-2`}>
      <Icon name={tone === 'bad' ? 'AlertTriangle' : 'CheckCircle2'} size={16} className={tone === 'bad' ? 'text-rose-400' : 'text-emerald-400'} />
      <span>{text}</span>
    </div>
  );
}

// a toast state with auto-hide
export function useToast() {
  const [t, setT] = useState(null), timer = useRef(0);
  const show = (text, tone) => { clearTimeout(timer.current); setT({ text, tone }); timer.current = setTimeout(() => setT(null), 2600); };
  return [t, show];
}

// copy to the clipboard with a short "copied" flag
export function useCopy() {
  const [copied, setCopied] = useState(false);
  const copy = async (text) => { try { await navigator.clipboard.writeText(text || ''); setCopied(true); setTimeout(() => setCopied(false), 1500); return true; } catch { return false; } };
  return [copied, copy];
}

// QA / status pill on cards
const PILL = { ok: 'bg-emerald-500/20 border-emerald-400/45 text-emerald-300', warn: 'bg-amber-500/20 border-amber-400/45 text-amber-300', bad: 'bg-rose-500/20 border-rose-400/45 text-rose-300', violet: 'bg-violet-500/20 border-violet-400/45 text-violet-200', cyan: 'bg-cyan-500/20 border-cyan-400/45 text-cyan-200' };
export const Pill = ({ tone = 'violet', children, title, className = '' }) => <span title={title} className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-semibold border shrink-0 uppercase ${PILL[tone] || PILL.violet} ${className}`}>{children}</span>;
