import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './ui.jsx';

// rendered into <body> (a portal) so glass parents with backdrop-filter never clip it.
// a centred glass dialog over a dimmed page, or a right slide-over drawer; Esc or a click outside closes it.
// tone: violet (default) | amber (paid) | rose
const BORDER = { neutral: 'border-violet-400/30', violet: 'border-violet-400/30', amber: 'border-amber-400/45', rose: 'border-rose-400/40', bad: 'border-rose-400/40' };
const STACK = [];
export default function Modal({ title, sub, icon, tag, tone = 'neutral', onClose, children, actions, wide, drawer }) {
  const onCloseRef = useRef(onClose); onCloseRef.current = onClose;
  // Esc closes only the top layer (a PAID confirm over the New Episode drawer closes alone)
  useEffect(() => {
    const me = {}; STACK.push(me);
    const k = (e) => { if (e.key === 'Escape' && STACK[STACK.length - 1] === me) { e.stopImmediatePropagation(); onCloseRef.current(); } };
    addEventListener('keydown', k);
    return () => { removeEventListener('keydown', k); STACK.splice(STACK.indexOf(me), 1); };
  }, []);
  const head = (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        {tag}
        <h3 className={`text-base font-bold text-white flex items-center gap-2 ${tag ? 'mt-2' : ''}`}>{icon && <Icon name={icon} size={16} className="text-violet-400" />}{title}</h3>
        {sub && <p className="text-xs text-slate-400 mt-0.5">{sub}</p>}
      </div>
      <button onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"><Icon name="X" size={16} /></button>
    </div>
  );
  if (drawer) return createPortal(
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex justify-end" onClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className="slide-in w-full max-w-[420px] h-full bg-[#101324]/95 backdrop-blur-2xl border-l border-violet-400/25 flex flex-col shadow-2xl">
        <div className="p-6 pb-4">{head}</div>
        <div className="flex-1 overflow-y-auto px-6 pb-6">{children}</div>
        {actions && <div className="modal-foot px-6 py-4 border-t border-white/[0.08] flex items-center gap-2">{actions}</div>}
      </div>
    </div>, document.body,
  );
  return createPortal(
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4" onClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className={`w-full ${wide ? 'max-w-2xl' : 'max-w-md'} max-h-[88vh] flex flex-col glass-panel rounded-3xl border ${BORDER[tone] || BORDER.neutral} shadow-2xl`}>
        <div className="p-6 pb-4">{head}</div>
        <div className="flex-1 overflow-y-auto px-6 pb-2 text-[13px] text-slate-200">{children}</div>
        {actions && <div className="modal-foot px-6 pt-3 pb-6 flex items-center justify-end gap-2">{actions}</div>}
      </div>
    </div>, document.body,
  );
}
