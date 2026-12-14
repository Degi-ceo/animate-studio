import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import Home from './Home.jsx';
import Episode from './Episode.jsx';
import Library from './Library.jsx';
import './styles.css';

// hash routes: #/, #/ep/<slug> and #/library
function App() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => { const f = () => setHash(location.hash); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  const m = /^#\/ep\/([a-z0-9-]+)/.exec(hash), lib = /^#\/library/.test(hash);
  return (
    <div className="app">
      <header className="top"><a href="#/" className="brand">● Animate Studio</a><span className="muted">from idea to finished film</span><span className="grow" /><nav><a href="#/" className={!m && !lib ? 'on' : ''}>Episodes</a><a href="#/library" className={lib ? 'on' : ''}>Library</a></nav></header>
      {m ? <Episode slug={m[1]} key={m[1]} /> : lib ? <Library /> : <Home />}
    </div>
  );
}
createRoot(document.getElementById('root')).render(<App />);
