// Lector de CSV: entiende comillas, saltos de línea dentro de comillas y separador coma o punto y coma (Excel en español)
export function parseCsv(text) {
  const clean = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (!clean.trim()) return [];

  const first = clean.split('\n', 1)[0] || '';
  const d = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';

  const rows = [];
  let row = [];
  let cur = '';
  let q = false;

  const end = () => {
    row.push(cur);
    cur = '';
    if (row.some(x => String(x).trim() !== '')) rows.push(row);
    row = [];
  };

  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (q) {
      if (c === '"') {
        if (clean[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          q = false;
        }
      } else {
        cur += c;
      }
    } else if (c === '"') {
      q = true;
    } else if (c === d) {
      row.push(cur);
      cur = '';
    } else if (c === '\n') {
      end();
    } else {
      cur += c;
    }
  }

  if (cur !== '' || row.length) end();

  const [header = [], ...body] = rows;
  const keys = header.map(x => String(x).toLowerCase().replace(/[^a-z0-9]/g, ''));
  if (!keys.length) return [];

  return body
    .map(v => {
      const obj = {};
      let hasValue = false;
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        if (!k) continue;
        const val = String(v[i] ?? '').trim();
        if (val !== '') hasValue = true;
        obj[k] = val;
      }
      return hasValue ? obj : null;
    })
    .filter(Boolean);
}
