// The Library screen's preview: stands in for an episode's score.js and builds a 4-second, one-shot
// timeline that shows the plugin named in the page's query (?kind=set&name=kitchen&format=16:9).
(function () {
  const U = globalThis.U;
  const q = new URLSearchParams(location.search);
  const kind = q.get('kind') || 'set', name = q.get('name') || 'sofa';
  const FORMAT = U.pickFormat('9:16');
  const [W, H] = U.formatSize(FORMAT);
  const D = 4;
  const shot = { scene: 'stand', time: 'evening', mood: 'happy', action: 'idle', cam: 'medium', camMove: 'static', fx: [], motion: 'none', in: 'cut', at: 0, end: D, stamps: [] };
  if (kind === 'set') Object.assign(shot, { scene: name, cam: 'wide', mood: 'neutral', card: { big: 'SEASON 2', sub: 'a library preview' }, with: { who: 'self', mood: 'smug' }, screen: { state: 'show' } });
  if (kind === 'mood') Object.assign(shot, { mood: name, cam: 'face' });
  if (kind === 'action') Object.assign(shot, { action: name, prop: 'remote' });
  if (kind === 'motion') Object.assign(shot, { motion: name, scene: name === 'plop' || name === 'slump' ? 'sofa' : 'stand' });
  if (kind === 'fx') Object.assign(shot, { fx: [name], mood: 'shocked', bg: 'blue', scene: name === 'burst' ? 'void' : 'stand' });
  if (kind === 'prop') Object.assign(shot, { action: 'hold', prop: name });
  if (kind === 'overlay') Object.assign(shot, { scene: 'sofa', stamps: name === 'stamps' ? [{ text: 'POW!', t: 0.6, hit: true }] : [] });
  const say = ['this', 'is', 'how', 'it', 'looks', 'in', 'the', 'studio'];
  const WORDS = say.map((w, i) => [w, 0.3 + i * 0.4, 0.62 + i * 0.4]);
  const ov = (n) => kind === 'overlay' && name === n;
  const TL = {
    title: 'preview', slug: 'preview', fps: 30, DURATION: D, WORDS, PUNCH: ['looks'], SHOTS: [shot],
    TITLES: ov('titles') ? [[0.2, D, 'CHAPTER ONE']] : [], TIMES: ov('titles') ? [[0.2, D, '10:00 PM']] : [],
    PHONES: ov('phone') ? [{ t0: 0.3, t1: D, app: 'bank', big: '-$40', title: 'Gym membership', color: '#2FBF71' }] : [],
    HUD: ov('hud') ? [{ t: 0, items: [{ label: 'EPISODES', value: '4/8' }, { label: 'ALARM IN', value: '2H', bad: true, dot: '#FF3B30' }] }] : [],
    FLASH: ov('flash') ? [0.5, 1.5, 2.5, 3.5] : [], REWIND: [], SFX: [], MUSIC: [], markers: {},
    EPISODE: { cast: {}, tv: null }, beats: [],
  };
  globalThis.SCORE = Object.assign({ FPS: 30, FORMAT, W, H, SAFE: U.safeArea(W, H), STYLE: 'paper', S: { all: [0, D] } }, TL);
})();
