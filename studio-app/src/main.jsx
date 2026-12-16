import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import Command from './Command.jsx';
import Episode from './Episode.jsx';
import Assets from './Assets.jsx';
import SettingsDrawer from './Settings.jsx';
import { useJobs, JobDock, QueuePage } from './Jobs.jsx';
import { ACTIVE, openSettings } from './api.js';
import { Icon } from './ui.jsx';
import '@fontsource-variable/inter';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import './styles.css';

// hash routes: #/ (Command Center), #/ep/<slug>, #/assets, #/queue (#/library still opens the assets page)
function App() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => { const f = () => setHash(location.hash); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  const [jobs] = useJobs();
  const ep = /^#\/ep\/([a-z0-9-]+)/.exec(hash), assets = /^#\/(assets|library)/.test(hash), queue = /^#\/queue/.test(hash);
  const running = jobs.filter(ACTIVE).length;
  const NAV = [['#/', 'Episodes', 'LayoutGrid', !ep && !assets && !queue || !!ep], ['#/assets', 'Audio & Assets', 'Music', assets], ['#/queue', 'Queue & Logs', 'ListOrdered', queue, running]];
  const last = jobs[jobs.length - 1], dock = !queue && (running > 0 || (last && last.status === 'failed'));
  return (
    <div className={`shell ${ep ? 'rail' : ''}`}>
      <nav className="side">
        <a href="#/" className="brand"><span className="logo" /><span>Animate Studio</span></a>
        {NAV.map(([href, label, icon, on, n]) => <a key={href} href={href} className={`nav ${on ? 'on' : ''}`} title={label}><Icon name={icon} /><span className="lbl">{label}</span>{n ? <span className="count"><i className="dot live" />{n}</span> : null}</a>)}
        <div className="grow" />
        <button className="nav" onClick={openSettings} title="Settings"><Icon name="Settings" /><span className="lbl">Settings</span></button>
      </nav>
      <div className={`content ${dock ? 'with-dock' : ''}`}>
        {ep ? <Episode slug={ep[1]} key={ep[1]} /> : assets ? <Assets /> : queue ? <QueuePage jobs={jobs} /> : <Command jobs={jobs} />}
      </div>
      {!queue && <JobDock jobs={jobs} />}
      <SettingsDrawer />
    </div>
  );
}
createRoot(document.getElementById('root')).render(<App />);
