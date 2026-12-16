import Modal from './Modal.jsx';
import { STEP_LABEL, PAID_STEPS } from './api.js';

// The one cost confirmation every paid action passes: what Claude and ElevenLabs will be asked for, the steps
// that run, and Confirm & Run (PAID). Only the confirm button sends confirm/paid: true to the server.
export default function PaidConfirm({ title, claude, eleven, steps, children, onCancel, onConfirm, busy, err, confirmLabel = 'Confirm & Run (PAID)' }) {
  return (
    <Modal title={title} tone="amber" onClose={onCancel}
      tag={<span className="font-mono text-[10px] px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200">PAID CONFIRMATION</span>}
      actions={<>
        <button className="btn" onClick={onCancel}>Cancel</button>
        <button className="btn amber" disabled={busy} onClick={onConfirm}>{busy ? 'Starting…' : confirmLabel}</button>
      </>}>
      <div className="grid grid-cols-2 gap-3 font-mono text-xs">
        <div className="p-3.5 rounded-2xl bg-[#070912] border border-white/[0.08]">
          <div className="text-[10px] text-slate-400">CLAUDE API</div>
          <div className="text-white font-bold mt-1">{claude || 'none'}</div>
        </div>
        <div className="p-3.5 rounded-2xl bg-[#070912] border border-amber-400/30">
          <div className="text-[10px] text-slate-400">ELEVENLABS</div>
          <div className="text-amber-300 font-bold mt-1">{eleven || '0 chars'}</div>
        </div>
      </div>
      {steps && steps.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {steps.map((s) => {
            const id = typeof s === 'string' ? s : s.id, paid = typeof s === 'string' ? PAID_STEPS.has(s) : s.paid;
            return <span key={id} title={typeof s === 'string' ? '' : s.what} className={`px-2.5 py-1 rounded-lg font-mono text-[11px] border ${paid ? 'bg-amber-500/15 border-amber-400/40 text-amber-200' : 'bg-[#080A14] border-white/[0.08] text-slate-300'}`}>{STEP_LABEL[id] || id}</span>;
          })}
        </div>
      )}
      {children && <div className="mt-4 text-xs text-slate-300 leading-relaxed space-y-2">{children}</div>}
      {err && <div className="err mt-3">{err}</div>}
    </Modal>
  );
}

// /api/autopilot/plan → the two tiles
export const planTiles = (plan) => ({
  claude: `${plan.estimate.claude.calls.min}–${plan.estimate.claude.calls.max} calls`,
  eleven: plan.estimate.elevenlabs.ttsChars ? `≤${plan.estimate.elevenlabs.ttsChars.toLocaleString('en')} TTS chars + ≤${plan.estimate.elevenlabs.sttSeconds} s STT` : '0 chars (Claude only)',
  steps: plan.steps,
});
