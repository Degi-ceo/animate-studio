import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import Home from './Home.jsx';
import Episode from './Episode.jsx';
import './styles.css';

// hash routes: #/  and  #/ep/<slug>
function App() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => { const f = () => setHash(location.hash); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  const m = /^#\/ep\/([a-z0-9-]+)/.exec(hash);
  return (
    <div className="app">
      <header className="top"><a href="#/" className="brand">● Animate Studio</a><span className="muted">od pomysłu do gotowego filmu</span></header>
      {m ? <Episode slug={m[1]} key={m[1]} /> : <Home />}
    </div>
  );
}
createRoot(document.getElementById('root')).render(<App />);
