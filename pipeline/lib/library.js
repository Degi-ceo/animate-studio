// The library on the Node side: load every plugin's manifest (never its drawing code) and bundle the
// plugin files into one script for the page. Loading runs in a fresh VM context each time, so a plugin
// file added or edited while the studio server runs is picked up on the next call.
const fs = require('fs'), path = require('path'), vm = require('vm');
const DIR = path.join(__dirname, '..', '..', 'studio', 'library');

function files() {
  const out = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name.endsWith('.js') && e.name !== 'registry.js') out.push(p); } };
  walk(DIR);
  return [path.join(DIR, 'registry.js'), ...out];
}

function load() {
  const ctx = vm.createContext({ console });
  const fileOf = new Map();
  for (const f of files()) {
    const n0 = ctx.Lib ? ctx.Lib.all.length : 0;
    vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
    for (const e of ctx.Lib.all.slice(n0)) fileOf.set(e, path.relative(DIR, f));
  }
  const L = ctx.Lib;
  const kinds = {};
  for (const e of L.all) {
    const it = L.list(e.kind).find((x) => x.name === e.name);
    if (it !== e) continue; // overridden by a later definition
    (kinds[e.kind] = kinds[e.kind] || []).push({ kind: e.kind, name: e.name, file: fileOf.get(e), manifest: JSON.parse(JSON.stringify(e.manifest)) });
  }
  for (const k of Object.keys(kinds)) { const order = L.list(k).map((x) => x.name); kinds[k].sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name)); }
  return { kinds, formats: L.formats ? JSON.parse(JSON.stringify(L.formats)) : {} };
}

// one script for the page: the registry, then every plugin file in path order
function bundle() {
  return files().map((f) => `// ---- library/${path.relative(DIR, f)} ----\n${fs.readFileSync(f, 'utf8')}`).join('\n');
}

module.exports = { DIR, files, load, bundle };
