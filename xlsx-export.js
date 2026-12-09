/* Заполняет шаблон «Коровин и Тихомиров»: зелёные столбцы E (ВЫДАНО) и F (Перечислено без НДС)
   у строк-позиций, комментарии в K, свои названия свободных строк в B, шапку F2:F5 / I2:I5.
   Все формулы шаблона остаются как есть; их значения пересчитываются и записываются в кэш,
   чтобы и предпросмотр на iPhone показывал итоги. Работает в браузере и в Node. */
(function (root) {
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const unesc = s => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  const colNum = c => { let n = 0; for (const ch of c) n = n * 26 + ch.charCodeAt(0) - 64; return n; };
  const colName = n => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = (n - 1 - m) / 26; } return s; };
  const r2 = v => Math.round(v * 100) / 100;
  const HEAD = { client: 'F2', product: 'F3', title: 'F4', date: 'F5', agency: 'I2', agencyProducer: 'I3', producer: 'I4', director: 'I5' };

  /* ---------- разбор листа ---------- */
  function parseSheet(xml, sst) {
    const rows = []; // {r, open, cells:[{ref,col,row,xml}], close}
    const head = xml.slice(0, xml.indexOf('<sheetData>') + 11);
    const sdEnd = xml.indexOf('</sheetData>');
    const tail = xml.slice(sdEnd);
    const body = xml.slice(head.length, sdEnd);
    const rowRe = /<row r="(\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g; let m;
    while ((m = rowRe.exec(body))) {
      const cells = []; const cRe = /<c r="([A-Z]+)(\d+)"[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g; let c;
      while ((c = cRe.exec(m[3] || ''))) cells.push({ col: colNum(c[1]), ref: c[1] + c[2], row: +c[2], xml: c[0] });
      rows.push({ r: +m[1], attrs: m[2], cells });
    }
    const colStyle = {};
    (head.match(/<col [^>]*>/g) || []).forEach(c => { const mn = +(/min="(\d+)"/.exec(c) || [])[1], mx = +(/max="(\d+)"/.exec(c) || [])[1], st = (/style="(\d+)"/.exec(c) || [])[1]; if (st) for (let i = mn; i <= mx; i++) colStyle[i] = st; });
    return { head, tail, rows, sst, colStyle };
  }
  function cellInfo(cx, sst) {
    const s = (/ s="(\d+)"/.exec(cx) || [])[1];
    const t = (/ t="(\w+)"/.exec(cx) || [])[1];
    const fm = /<f([^>]*?)(?:\/>|>([\s\S]*?)<\/f>)/.exec(cx);
    const v = (/<v>([\s\S]*?)<\/v>/.exec(cx) || [])[1];
    let val = null;
    if (t === 's' && v != null) val = sst[+v];
    else if (t === 'inlineStr') val = unesc(((/<t[^>]*>([\s\S]*?)<\/t>/.exec(cx)) || [, ''])[1]);
    else if (t === 'str') val = v != null ? unesc(v) : '';
    else if (t === 'b') val = v === '1';
    else if (v != null) val = +v;
    return { s, t, f: fm ? { attrs: fm[1], text: fm[2] != null ? unesc(fm[2]) : null } : null, val };
  }
  function serialize(sh) {
    return sh.head + sh.rows.map(r => '<row r="' + r.r + '"' + r.attrs + (r.cells.length ? '>' + r.cells.map(c => c.xml).join('') + '</row>' : '/>')).join('') + sh.tail;
  }
  function getRow(sh, r) {
    let i = sh.rows.findIndex(x => x.r >= r);
    if (i >= 0 && sh.rows[i].r === r) return sh.rows[i];
    const row = { r, attrs: '', cells: [] };
    if (i < 0) sh.rows.push(row); else sh.rows.splice(i, 0, row);
    return row;
  }
  // val: {n} число | {s} текст | {f, n} формула с кэшем
  function setCell(sh, ref, val) {
    const m = /^([A-Z]+)(\d+)$/.exec(ref), col = colNum(m[1]), r = +m[2], row = getRow(sh, r);
    let i = row.cells.findIndex(c => c.col >= col);
    const old = i >= 0 && row.cells[i].col === col ? row.cells[i] : null;
    const s = val.st != null ? val.st : old ? (/ s="(\d+)"/.exec(old.xml) || [])[1] : (row.attrs.match(/ s="(\d+)"[^>]*customFormat="1"/) || [])[1] || sh.colStyle[col];
    const open = '<c r="' + ref + '"' + (s ? ' s="' + s + '"' : '');
    let x;
    if (val.f != null) x = open + '><f>' + esc(val.f) + '</f><v>' + val.n + '</v></c>';
    else if (val.n != null) x = open + '><v>' + val.n + '</v></c>';
    else if (val.s != null && val.s !== '') x = open + ' t="inlineStr"><is><t xml:space="preserve">' + esc(val.s) + '</t></is></c>';
    else x = open + '/>';
    const cell = { col, ref, row: r, xml: x };
    if (old) row.cells[i] = cell; else if (i < 0) row.cells.push(cell); else row.cells.splice(i, 0, cell);
  }

  /* ---------- пересчёт формул ---------- */
  function shiftFormula(f, dr, dc) {
    return f.replace(/(\$?)([A-Z]{1,3})(\$?)(\d+)(?![\d(])/g, (all, d1, c, d2, r) =>
      (d1 || '') + (d1 ? c : colName(colNum(c) + dc)) + (d2 || '') + (d2 ? r : (+r + dr)));
  }
  function recalc(sh) {
    const cells = {}, shared = {};
    for (const row of sh.rows) for (const c of row.cells) {
      const info = cellInfo(c.xml, sh.sst); info.cell = c; cells[c.ref] = info;
      if (info.f && / t="shared"/.test(info.f.attrs) && info.f.text != null) shared[(/ si="(\d+)"/.exec(info.f.attrs) || [])[1]] = { text: info.f.text, row: c.row, col: c.col };
    }
    const formulas = {};
    for (const ref in cells) {
      const info = cells[ref]; if (!info.f) continue;
      if (info.f.text != null && info.f.text !== '') formulas[ref] = info.f.text;
      else { const si = (/ si="(\d+)"/.exec(info.f.attrs) || [])[1], base = shared[si]; if (base) formulas[ref] = shiftFormula(base.text, info.cell.row - base.row, info.cell.col - base.col); }
    }
    const memo = {}, busy = {};
    const num = v => typeof v === 'number' ? v : typeof v === 'boolean' ? +v : (v == null || v === '' ? 0 : (isNaN(+v) ? 0 : +v));
    function value(ref) {
      if (ref in memo) return memo[ref];
      if (formulas[ref] != null) {
        if (busy[ref]) return 0; busy[ref] = 1;
        let v; try { v = evalF(formulas[ref]); } catch (e) { v = 0; }
        busy[ref] = 0; return (memo[ref] = v);
      }
      const c = cells[ref]; return (memo[ref] = c ? c.val : null);
    }
    function range(a, b) {
      const A = /([A-Z]+)(\d+)/.exec(a), B = /([A-Z]+)(\d+)/.exec(b), out = [];
      for (let r = Math.min(+A[2], +B[2]); r <= Math.max(+A[2], +B[2]); r++)
        for (let c = Math.min(colNum(A[1]), colNum(B[1])); c <= Math.max(colNum(A[1]), colNum(B[1])); c++) out.push(value(colName(c) + r));
      return out;
    }
    function evalF(src) {
      const toks = src.replace(/\$/g, '').match(/[A-Z]+\d+:[A-Z]+\d+|[A-Z]+\d+(?![\w(])|[A-Z][A-Z0-9.]*(?=\()|\d+(?:\.\d+)?(?:E[+-]?\d+)?|"[^"]*"|[-+*/^(),;&]|<=|>=|<>|[<>=]/g) || [];
      let i = 0; const peek = () => toks[i], next = () => toks[i++];
      function cmp() { let v = cat(); while (['=', '<>', '<', '>', '<=', '>='].includes(peek())) { const op = next(), w = cat(); v = compare(v, w, op); } return v; }
      function cat() { let v = expr(); while (peek() === '&') { next(); v = String(v ?? '') + String(expr() ?? ''); } return v; }
      function compare(a, b, op) { if (a == null) a = typeof b === 'string' ? '' : 0; if (b == null) b = typeof a === 'string' ? '' : 0;
        if (typeof a === 'string' || typeof b === 'string') { a = String(a).toLowerCase(); b = String(b).toLowerCase(); }
        return op === '=' ? a === b : op === '<>' ? a !== b : op === '<' ? a < b : op === '>' ? a > b : op === '<=' ? a <= b : a >= b; }
      function expr() { let v = term(); while (peek() === '+' || peek() === '-') { const op = next(), w = term(); v = op === '+' ? num(v) + num(w) : num(v) - num(w); } return v; }
      function term() { let v = pow(); while (peek() === '*' || peek() === '/') { const op = next(), w = pow(); v = op === '*' ? num(v) * num(w) : (num(w) ? num(v) / num(w) : 0); } return v; }
      function pow() { let v = unary(); while (peek() === '^') { next(); v = Math.pow(num(v), num(unary())); } return v; }
      function unary() { if (peek() === '-') { next(); return -num(unary()); } if (peek() === '+') { next(); return unary(); } return atom(); }
      function args() { const a = []; next(); if (peek() === ')') { next(); return a; } for (;;) { const t = peek(); if (/^[A-Z]+\d+:[A-Z]+\d+$/.test(t) && (toks[i + 1] === ',' || toks[i + 1] === ';' || toks[i + 1] === ')')) { next(); const [x, y] = t.split(':'); a.push(range(x, y)); } else a.push(cmp()); const s = next(); if (s === ')') return a; } }
      function atom() {
        const t = next();
        if (t === '(') { const v = cmp(); next(); return v; }
        if (/^\d/.test(t)) return +t;
        if (/^"/.test(t)) return t.slice(1, -1);
        if (/^[A-Z]+\d+:[A-Z]+\d+$/.test(t)) { const [x, y] = t.split(':'); return range(x, y).reduce((s, v) => s + (typeof v === 'number' ? v : 0), 0); }
        if (/^[A-Z]+\d+$/.test(t)) return value(t);
        if (/^[A-Z]/.test(t)) {
          const a = args(), flat = a.flatMap(x => Array.isArray(x) ? x.filter(v => typeof v === 'number') : [num(x)]);
          switch (t) {
            case 'IF': return (typeof a[0] === 'string' ? a[0] !== '' : !!num(a[0])) ? (a.length > 1 ? a[1] : true) : (a.length > 2 ? a[2] : false);
            case 'SUM': return flat.reduce((s, v) => s + v, 0);
            case 'ROUND': { const n = num(a[0]), d = num(a[1]), k = Math.pow(10, d); return Math.round(n * k + Math.sign(n) * 1e-9) / k; }
            case 'ABS': return Math.abs(num(a[0]));
            case 'MIN': return flat.length ? Math.min(...flat) : 0;
            case 'MAX': return flat.length ? Math.max(...flat) : 0;
            default: return 0;
          }
        }
        return 0;
      }
      return cmp();
    }
    // записать кэш
    for (const ref in formulas) {
      const info = cells[ref], v = value(ref), c = info.cell;
      const isStr = typeof v === 'string', isB = typeof v === 'boolean';
      const out = isStr ? esc(v) : isB ? (v ? 1 : 0) : (typeof v === 'number' && isFinite(v) ? Math.round(v * 1e9) / 1e9 : 0);
      c.xml = c.xml.replace(/^<c[^>]*?(?=\/?>)/, o => o.replace(/ t="\w+"/, '') + (isStr ? ' t="str"' : isB ? ' t="b"' : '')).replace(/<v>[\s\S]*?<\/v>|<v\/>/, '');
      c.xml = c.xml.replace(/(<f[^>]*?(?:\/>|>[\s\S]*?<\/f>))/, '$1<v>' + out + '</v>');
    }
    return value;
  }

  function parseSST(xml) {
    const out = []; const re = /<si>([\s\S]*?)<\/si>/g; let m;
    while ((m = re.exec(xml || ''))) out.push(unesc((m[1].match(/<t[^>]*>([\s\S]*?)<\/t>/g) || []).map(t => t.replace(/<[^>]+>/g, '')).join('')));
    return out;
  }

  /* ---------- сборка отчёта ---------- */
  function fillSheet(tpl, p) {
    const sst = parseSST(tpl.parts['xl/sharedStrings.xml']);
    const sh = parseSheet(tpl.parts['xl/worksheets/sheet1.xml'], sst);
    const valid = new Set(tpl.positions.map(x => x.r));
    const by = {};
    [...(p.expenses || [])].sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.t || 0) - (b.t || 0)).forEach(x => {
      if (!valid.has(x.row) || !(+x.amount)) return;
      const g = by[x.row] = by[x.row] || { cash: [], bank: [], com: [] };
      (x.type === 'bank' ? g.bank : g.cash).push({ net: r2(+x.amount), rate: +x.rate || 0, vat: !!x.vat });
      if (x.comment && x.comment.trim()) g.com.push(x.comment.trim());
    });
    const cellVal = ref => { for (const row of sh.rows) for (const c of row.cells) if (c.ref === ref) return cellInfo(c.xml, sst).val; return null; };
    const amounts = list => {
      if (!list.length) return null;
      const sum = r2(list.reduce((s, v) => s + v, 0));
      return list.length === 1 ? { n: sum } : { f: list.map(v => String(v)).join('+'), n: sum };
    };
    // итоговая сумма с налогом: формула показывает, из чего сложилась (10000/(1-0.1)*1.05+500)
    const expAmounts = list => {
      if (!list.length) return null;
      const terms = list.map(x => x.rate || x.vat ? String(x.net) + (x.rate ? '/(1-' + (x.rate / 100) + ')' : '') + (x.vat ? '*1.05' : '') : String(x.net));
      const n = list.reduce((s, x) => s + grossOf(x.net, x.rate, x.vat), 0);
      return list.length === 1 && !list[0].rate && !list[0].vat ? { n: list[0].net } : { f: terms.join('+'), n };
    };
    for (const r in by) {
      const g = by[r];
      const e = expAmounts(g.cash), f = expAmounts(g.bank);
      if (e) setCell(sh, 'E' + r, e);
      if (f) setCell(sh, 'F' + r, f);
      if (g.com.length) {
        const prev = cellVal('K' + r); const pre = typeof prev === 'string' && prev.trim() ? prev.trim() + '; ' : '';
        setCell(sh, 'K' + r, { s: pre + [...new Set(g.com)].join('; ') });
      }
    }
    const names = p.rowNames || {};
    for (const pos of tpl.positions) { const nm = (names[pos.r] || '').trim(); if (nm && nm !== pos.n) setCell(sh, 'B' + pos.r, { s: nm }); }
    // Приход: до 5 мест (строка с источником, ниже — «без налога» C, налог D, с налогом E по формуле шаблона)
    incomeGroups(p).slice(0, INC_ROWS.length).forEach((g, i) => {
      const r = INC_ROWS[i];
      setCell(sh, 'B' + (r - 1), { s: g.source });
      setCell(sh, 'C' + r, amounts(g.list));
      setCell(sh, 'D' + r, { n: g.rate / 100 });
      const ls = tpl.meta && tpl.meta.incLabelStyle;
      setCell(sh, 'D' + (r - 1), { s: g.vat ? 'налог + НДС 5%' : 'налог', st: ls });
      setCell(sh, 'E' + (r - 1), { s: 'с налогом', st: ls });
      if (g.vat) setCell(sh, 'E' + r, { f: 'IF(C' + r + '="","",C' + r + '/(1-D' + r + ')*1.05)', n: 0 });
    });
    const h = p.head || {};
    for (const k in HEAD) if (h[k] && String(h[k]).trim()) setCell(sh, HEAD[k], { s: String(h[k]).trim() });
    const value = recalc(sh);
    return { xml: serialize(sh), value };
  }

  const INC_ROWS = [242, 245, 248, 251, 254];
  function incomeGroups(p) {
    const out = [], idx = {};
    [...(p.incomes || [])].sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.t || 0) - (b.t || 0)).forEach(x => {
      const src = (x.source || '').trim() || 'Без источника', rate = +x.rate || 0, vat = !!x.vat, k = src.toLowerCase() + '|' + rate + '|' + vat;
      if (!(+x.net)) return;
      if (!(k in idx)) { idx[k] = out.length; out.push({ source: src, rate, vat, list: [] }); }
      out[idx[k]].list.push(r2(+x.net));
    });
    return out;
  }
  const grossOf = (net, rate, vat) => net / (1 - (+rate || 0) / 100) * (vat ? 1.05 : 1);
  root.incomeGroups = incomeGroups; root.INC_SLOTS = INC_ROWS.length; root.incGross = grossOf;

  async function buildReport(tpl, p, JSZip) {
    const { xml } = fillSheet(tpl, p);
    const zip = new JSZip();
    for (const path in tpl.parts) zip.file(path, path === 'xl/worksheets/sheet1.xml' ? xml : tpl.parts[path]);
    for (const path in (tpl.bins || {})) zip.file(path, tpl.bins[path], { base64: true });
    return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 6 },
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  root.buildReport = buildReport; root.fillSheet = fillSheet;
  if (typeof module !== 'undefined') module.exports = { buildReport, fillSheet, incomeGroups };
})(typeof window !== 'undefined' ? window : globalThis);
