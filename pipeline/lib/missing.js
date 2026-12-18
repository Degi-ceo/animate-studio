// episodes/missing-assets.json: everything a writer or director wished it could draw, across all episodes.
// { updated, assets: { "<name>": { count, episodes: [slug, ...] } } }  (count = episodes that asked; idempotent)
const fs = require('fs');
const path = require('path');

const fileOf = (root) => path.join(require('./paths').episodes(root), 'missing-assets.json');
function read(root) { try { return JSON.parse(fs.readFileSync(fileOf(root), 'utf8')); } catch (e) { return { updated: null, assets: {} }; } }

function record(root, slug, names) {
  const list = [...new Set((names || []).map((n) => String(n).trim().toLowerCase()).filter(Boolean))];
  if (!list.length) return read(root);
  const db = read(root);
  for (const n of list) {
    const a = db.assets[n] || (db.assets[n] = { count: 0, episodes: [] });
    if (!a.episodes.includes(slug)) a.episodes.push(slug);
    a.count = a.episodes.length;
  }
  db.updated = new Date().toISOString();
  db.assets = Object.fromEntries(Object.entries(db.assets).sort((x, y) => y[1].count - x[1].count || x[0].localeCompare(y[0])));
  fs.mkdirSync(path.dirname(fileOf(root)), { recursive: true });
  fs.writeFileSync(fileOf(root), JSON.stringify(db, null, 2));
  return db;
}

module.exports = { record, read, fileOf };
