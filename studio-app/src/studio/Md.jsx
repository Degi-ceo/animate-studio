// tiny markdown: headings, tables, lists, bold. Enough for plan.md / shotlist.md
export default function Md({ text }) {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const inl = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`(.+?)`/g, '<code>$1</code>');
  const out = []; const lines = String(text).split('\n');
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^\|/.test(l)) {
      const rows = []; while (i < lines.length && /^\|/.test(lines[i])) { if (!/^\|[\s:|-]+\|$/.test(lines[i])) rows.push(lines[i]); i++; } i--;
      out.push('<table>' + rows.map((r, k) => '<tr>' + r.split('|').slice(1, -1).map((c) => `<${k ? 'td' : 'th'}>${inl(c.trim())}</${k ? 'td' : 'th'}>`).join('') + '</tr>').join('') + '</table>');
    } else if (/^#{1,4} /.test(l)) { const n = l.match(/^#+/)[0].length; out.push(`<h${n + 2}>${inl(l.slice(n + 1))}</h${n + 2}>`); }
    else if (/^\s*[-*] /.test(l)) out.push(`<div>• ${inl(l.replace(/^\s*[-*] /, ''))}</div>`);
    else if (l.trim()) out.push(`<p>${inl(l)}</p>`);
  }
  return <div className="md" dangerouslySetInnerHTML={{ __html: out.join('') }} />;
}
