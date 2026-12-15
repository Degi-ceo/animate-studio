import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import Command from './Command.jsx';
import Episode from './Episode.jsx';
import Assets from './Assets.jsx';
import SettingsDrawer from './Settings.jsx';
import { useJobs, JobDock, QueuePage } from './Jobs.jsx';
import { ACTIVE, openSettings } from './api.js';
import './styles.css';

// hash routes: #/ (Command Center), #/ep/<slug>, #/assets, #/queue (#/library still opens the assets page)
function App() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => { const f = () => setHash(location.hash); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  const [jobs] = useJobs();
  const ep = /^#\/ep\/([a-z0-9-]+)/.exec(hash), assets = /^#\/(assets|library)/.test(hash), queue = /^#\/queue/.test(hash);
  const running = jobs.filter(ACTIVE).length;
  const NAV = [['#/', 'Studio / Episodes', '▦', !ep && !assets && !queue || !!ep], ['#/assets', 'Audio & Assets', '♫', assets], ['#/queue', 'Queue / Logs', '≡', queue, running]];
  return (
    <div className="shell">
      <nav className="side">
        <a href="#/" className="brand"><span className="logo">●</span><span>Animate<b>Studio</b></span></a>
        {NAV.map(([href, label, icon, on, n]) => <a key={href} href={href} className={`nav ${on ? 'on' : ''}`}><span className="ico">{icon}</span>{label}{n ? <span className="count">{n}</span> : null}</a>)}
        <div className="grow" />
        <button className="nav settings-link" onClick={openSettings}><span className="ico">⚙</span>Settings</button>
        <div className="legend small" title="FREE: no API at all · PAID: calls Claude and/or ElevenLabs"><span><i className="dot free" />FREE · no API</span><span><i className="dot paid" />PAID · API</span></div>
      </nav>
      <div className="content">
        {ep ? <div className="page"><Episode slug={ep[1]} key={ep[1]} /></div> : assets ? <Assets /> : queue ? <QueuePage jobs={jobs} /> : <Command jobs={jobs} />}
      </div>
      {!queue && <JobDock jobs={jobs} />}
      <SettingsDrawer />
    </div>
  );
}
createRoot(document.getElementById('root')).render(<App />);
