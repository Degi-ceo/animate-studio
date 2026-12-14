// THE LIBRARY REGISTRY. Every scene ("set"), mood, action, motion, effect, overlay and prop is a plugin
// file in studio/library/<kind>/ that registers itself here with a manifest (what it is, for the writer AI
// and the UI) and a factory (how to draw it, given the studio's shared helpers). The pipeline reads only the
// manifests (pipeline/lib/library.js builds pipeline/catalog.js from them); the page calls the factories.
//
//   Lib.define(kind, name, manifest, (E) => impl)         one plugin
//   Lib.group(kind, { name: manifest, ... }, (E) => ({ name: impl, ... }))   several small ones in one file
//
// manifest: { describe, order, tags, hidden, anchors: { face: [x, y] }, cam, wideSafe, ... }
(function () {
  const L = globalThis.Lib || (globalThis.Lib = {});
  if (L.define) return;
  L.all = [];
  L.define = (kind, name, manifest, factory) => { L.all.push({ kind, name, manifest: manifest || {}, factory, i: L.all.length }); };
  L.group = (kind, manifests, factory) => {
    const g = { factory, impl: null };
    for (const [name, m] of Object.entries(manifests)) L.all.push({ kind, name, manifest: m || {}, group: g, i: L.all.length });
  };
  const key = (e) => (e.manifest.order != null ? e.manifest.order : 1e9);
  L.list = (kind) => L.all.filter((e) => e.kind === kind).sort((a, b) => key(a) - key(b) || a.i - b.i);
  L.get = (kind, name) => { let r = null; for (const e of L.all) if (e.kind === kind && e.name === name) r = e; return r; };
  L.manifest = (kind, name) => { const e = L.get(kind, name); return e ? e.manifest : null; };
  // instantiate every plugin of a kind against the shared helpers E (a later definition of a name wins)
  L.build = (kind, E) => {
    const out = {};
    for (const e of L.list(kind)) {
      if (e.group) { if (!e.group.impl) e.group.impl = e.group.factory(E); out[e.name] = e.group.impl[e.name]; }
      else out[e.name] = e.factory ? e.factory(E) : null;
    }
    return out;
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = L;
})();
