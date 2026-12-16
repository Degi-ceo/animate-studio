import { Icon } from './ui.jsx';
// a centred dialog over a dimmed page; Esc or a click outside closes it
import { useEffect } from 'react';

export default function Modal({ title, tone = 'neutral', onClose, children, actions, wide, drawer }) {
  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [onClose]);
  return (
    <div className={`scrim ${drawer ? 'right' : ''}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal tone-${tone} ${wide ? 'wide' : ''} ${drawer ? 'drawer' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head"><h3>{title}</h3><button className="icon" onClick={onClose} aria-label="Close"><Icon name="X" /></button></div>
        <div className="modal-body">{children}</div>
        {actions && <div className="modal-foot">{actions}</div>}
      </div>
    </div>
  );
}
