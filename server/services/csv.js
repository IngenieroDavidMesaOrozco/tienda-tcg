// Lector de CSV: entiende comillas, saltos de línea dentro de comillas y separador coma o punto y coma (Excel en español)
export function parseCsv(text) {
  text = text.replace(/^\uFEFF/, '');
  const first = text.split(/\r?\n/, 1)[0], d = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
  const rows = []; let row = [], cur = '', q = false;
  const end = () => { row.push(cur); cur = ''; if (row.some(x => x !== '')) rows.push(row); row = []; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === d) { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; end(); }
    else cur += c;
  }
  if (cur !== '' || row.length) end();
  const [h = [], ...body] = rows, keys = h.map(x => x.toLowerCase().replace(/[^a-z0-9]/g, ''));
  return body.map(v => Object.fromEntries(keys.map((k, i) => [k, (v[i] ?? '').trim()])));
}
