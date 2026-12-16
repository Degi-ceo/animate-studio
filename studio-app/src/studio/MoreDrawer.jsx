import { api, STAGE_LABEL, FORMATS, ago } from '../api.js';
import Modal from '../Modal.jsx';
import Candidates from '../Candidates.jsx';
import { BlockedReport, Log } from '../Jobs.jsx';
import { Pills } from '../ui.jsx';
import Md from './Md.jsx';

// More ▾ in the studio's top bar: everything that is not on the main stack: the director's plan and shot list,
// the job log, the episode's own settings, and the candidates / gate report.
export const GATE_LABEL = { script: 'Script', voice: 'Voiceover', storyboard: 'Storyboard', publish: 'Publish' };

export default function MoreDrawer({ tab, setTab, onClose, ep, log, cfg, run, reload, running }) {
  const tabs = [['plan', 'Direction'], ['log', 'Log'], ['settings', 'Settings']];
  if (ep.candidates || ep.blocked) tabs.push(['cands', ep.candidates ? 'Candidates' : 'Gate']);
  return (
    <Modal drawer title="Episode details" icon="SlidersHorizontal" sub={ep.title} onClose={onClose}>
      <Pills className="mb-5" items={tabs} value={tab} onChange={setTab} />
      {tab === 'plan' && <><Md text={ep.plan || 'No director’s plan yet.'} />{ep.shotlist && <details className="fold mt-4"><summary>Shot list, second by second</summary><Md text={ep.shotlist} /></details>}</>}
      {tab === 'log' && <Log lines={log} tall />}
      {tab === 'settings' && <EpisodeSettings ep={ep} onSaved={reload} run={run} cfg={cfg} />}
      {tab === 'cands' && <>{ep.blocked && <BlockedReport b={ep.blocked} />}{ep.candidates && <div className="mt-4"><Candidates slug={ep.slug} inline onChange={reload} busy={running} /></div>}</>}
    </Modal>
  );
}

function EpisodeSettings({ ep, onSaved, run, cfg }) {
  const s = ep.settings, fmt = (ep.episode && ep.episode.format) || (ep.idea && ep.idea.format) || '9:16';
  const save = (patch) => api.put(`/api/episodes/${ep.slug}/settings`, patch).then(onSaved);
  return (
    <div className="space-y-6">
      <div className="field"><span className="label" title="The camera re-frames every shot; changing it rebuilds from the Edit stage">Frame</span>
        {FORMATS.map(([f, l]) => <label key={f} className="check"><input type="radio" name="fmt" checked={fmt === f} onChange={() => save({ format: f })} />{l}</label>)}</div>
      <div className="field"><span className="label" title="The autopilot always stops on a problem too">Stop at gates</span>
        {Object.keys(GATE_LABEL).map((g) => <label key={g} className="check"><input type="checkbox" checked={!!s.gates[g]} onChange={(e) => save({ gates: { [g]: e.target.checked } })} />{GATE_LABEL[g]}</label>)}</div>
      <div className="field"><span className="label">Render</span><label className="check"><input type="checkbox" checked={!!s.draft} onChange={(e) => save({ draft: e.target.checked })} />Draft (half resolution, ~4× faster)</label></div>
      <div className="field"><span className="label" title="Paid stages keep their existing take here; a fresh take goes through Run stage and its confirmation">Rerun, keep takes (free)</span>
        <div className="row">{(cfg ? cfg.stages : []).map((st) => <button key={st} className="btn small" onClick={() => run(st, st)}>{STAGE_LABEL[st]}</button>)}</div></div>
      <p className="text-[11px] text-slate-500">Last change {ago(ep.updated)}</p>
    </div>
  );
}
