// Small shared building blocks: a status dot, the PAID tag, segmented tabs and a popover menu.
// Everything is flat: one panel colour, 1 px lines, one accent for paid actions.
import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, ArrowRight, Check, ChevronDown, ChevronRight, Circle, Clapperboard, Copy, Download, ExternalLink, FileText, Film, Keyboard, LayoutGrid, ListOrdered, MoreHorizontal, Music, Pause, PenLine, Play, Plus, RefreshCw, RotateCcw, Search, Settings, Sparkles, Square, Upload, X, Wand2, AudioLines, Mic } from 'lucide-react';
const L = { AlertTriangle, ArrowLeft, ArrowRight, Check, ChevronDown, ChevronRight, Circle, Clapperboard, Copy, Download, ExternalLink, FileText, Film, Keyboard, LayoutGrid, ListOrdered, MoreHorizontal, Music, Pause, PenLine, Play, Plus, RefreshCw, RotateCcw, Search, Settings, Sparkles, Square, Upload, X, Wand2, AudioLines, Mic };

// one icon set (Lucide) at one size and stroke everywhere: <Icon name="Play" />
export function Icon({ name, size = 16, className = '', ...rest }) {
  const C = L[name] || L.Circle;
  return <C size={size} strokeWidth={1.75} className={`ico ${className}`} aria-hidden="true" {...rest} />;
}

export const Dot = ({ tone = 'faint', title }) => <i className={`dot ${tone}`} title={title} />;
export const PaidTag = ({ title = 'Calls a paid API (Claude and/or ElevenLabs) after a confirmation' }) => <span className="paid-tag" title={title}>PAID</span>;

// a row of tabs; items: [key, label, count?]
export function Tabs({ items, value, onChange, className = '' }) {
  return (
    <div className={`tabs ${className}`} role="tablist">
      {items.map(([k, l, n]) => (
        <button key={k} role="tab" aria-selected={value === k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>
          {l}{n != null && <span className="n">{n}</span>}
        </button>
      ))}
    </div>
  );
}

// a compact segmented switch; items: [key, label, disabled?, title?]
export function Seg({ items, value, onChange, label }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {items.map(([k, l, off, t]) => <button key={k} className={value === k ? 'on' : ''} disabled={off} title={t} onClick={() => onChange(k)}>{l}</button>)}
    </div>
  );
}

// a button that opens a popover; a click outside, Esc or picking an item closes it
export function Menu({ label, className = '', align = 'right', up, title, disabled, children, width }) {
  const [open, setOpen] = useState(false), ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const down = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const key = (e) => { if (e.key === 'Escape') setOpen(false); };
    addEventListener('mousedown', down); addEventListener('keydown', key);
    return () => { removeEventListener('mousedown', down); removeEventListener('keydown', key); };
  }, [open]);
  return (
    <div className="menu-wrap" ref={ref}>
      <button className={`btn ${className} ${open ? 'open' : ''}`} title={title} disabled={disabled} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>{label}</button>
      {open && (
        <div className={`menu ${align} ${up ? 'up' : ''}`} role="menu" style={width ? { width } : null} onClick={(e) => { if (e.target.closest('[data-close]')) setOpen(false); }}>
          {typeof children === 'function' ? children(() => setOpen(false)) : children}
        </div>
      )}
    </div>
  );
}

export function MenuItem({ onClick, href, download, disabled, paid, dot, hint, on, children, title }) {
  const inner = <>{dot && <Dot tone={dot} />}<span className="mi-label">{children}</span>{hint && <span className="mi-hint">{hint}</span>}{paid && <PaidTag />}</>;
  if (href) return <a className={`mi ${on ? 'on' : ''}`} role="menuitem" data-close href={href} download={download} title={title}>{inner}</a>;
  return <button className={`mi ${on ? 'on' : ''}`} role="menuitem" data-close disabled={disabled} onClick={onClick} title={title}>{inner}</button>;
}
export const MenuSep = ({ label }) => <div className="mi-sep">{label}</div>;
