"""Правки шаблона «Коровин и Тихомиров» перед упаковкой в template.json:
- столбец K: очистить все значения, шрифт 12;
- блок «Получено»: очистить источники (B241…B253) и суммы (C242…C254),
  D = налог % (формат «с налогом 10%»), E = сумма с налогом =IF(C="";"";C/(1-D))."""
import re

INC_NAME_ROWS = [241, 244, 247, 250, 253]
INC_ROWS = [r + 1 for r in INC_NAME_ROWS]

def colnum(c):
    n = 0
    for ch in c: n = n * 26 + ord(ch) - 64
    return n

def set_cell(xml, ref, cell_xml):
    col, row = re.match(r'([A-Z]+)(\d+)', ref).groups()
    m = re.search(r'<row r="%s"[^>]*?(/>|>(.*?)</row>)' % row, xml, re.S)
    assert m, ref
    inner = m.group(2) or ''
    cells = re.findall(r'<c r="[A-Z]+\d+"[^>]*?(?:/>|>.*?</c>)', inner, re.S)
    out, placed = [], False
    for c in cells:
        cc = re.match(r'<c r="([A-Z]+)', c).group(1)
        if cc == col: out.append(cell_xml); placed = True; continue
        if not placed and colnum(cc) > colnum(col): out.append(cell_xml); placed = True
        out.append(c)
    if not placed: out.append(cell_xml)
    head = re.match(r'<row r="%s"[^>]*?' % row, m.group(0)).group(0)
    return xml[:m.start()] + head + '>' + ''.join(out) + '</row>' + xml[m.end():]

def get_s(xml, ref):
    m = re.search(r'<c r="%s"(?: s="(\d+)")?' % ref, xml)
    return m.group(1) if m else None

def apply(parts):
    st = parts['xl/styles.xml']; sh = parts['xl/worksheets/sheet1.xml']
    fonts_m = re.search(r'<fonts count="(\d+)"([^>]*)>(.*?)</fonts>', st, re.S)
    fonts = re.findall(r'<font>.*?</font>|<font/>', fonts_m.group(3), re.S)
    xfs_m = re.search(r'<cellXfs count="(\d+)">(.*?)</cellXfs>', st, re.S)
    xfs = re.findall(r'<xf [^>]*?(?:/>|>.*?</xf>)', xfs_m.group(2), re.S)
    nf_m = re.search(r'<numFmts count="(\d+)">(.*?)</numFmts>', st, re.S)
    numfmts = re.findall(r'<numFmt [^>]*/>', nf_m.group(2))

    font12 = {}
    def big_font(fid):
        if fid not in font12:
            f = fonts[fid]
            f = re.sub(r'<sz val="[\d.]+"/>', '<sz val="12"/>', f) if '<sz ' in f else f.replace('<font>', '<font><sz val="12"/>')
            fonts.append(f); font12[fid] = len(fonts) - 1
        return font12[fid]
    xf12 = {}
    def big_xf(s):
        s = int(s or 0)
        if s not in xf12:
            x = xfs[s]; fid = int(re.search(r'fontId="(\d+)"', x).group(1))
            x = re.sub(r'fontId="\d+"', 'fontId="%d"' % big_font(fid), x)
            if 'applyFont=' not in x: x = x.replace('<xf ', '<xf applyFont="1" ', 1)
            xfs.append(x); xf12[s] = len(xfs) - 1
        return xf12[s]
    def xf_with_fmt(s, fmt_id):
        x = re.sub(r'numFmtId="\d+"', 'numFmtId="%d"' % fmt_id, xfs[int(s or 0)])
        x = re.sub(r' applyNumberFormat="\d"', '', x).replace('<xf ', '<xf applyNumberFormat="1" ', 1)
        xfs.append(x); return len(xfs) - 1

    # K: значения убрать, шрифт 12 (и у ячеек, и у стиля столбца)
    def fix_k(m):
        ref, s = m.group(1), m.group(2)
        return '<c r="%s" s="%d"/>' % (ref, big_xf(s))
    sh = re.sub(r'<c r="(K\d+)"(?: s="(\d+)")?[^>]*?(?:/>|>.*?</c>)', fix_k, sh, flags=re.S)
    sh = re.sub(r'(<col min="11" max="11"[^>]*?style=")(\d+)"', lambda m: m.group(1) + str(big_xf(m.group(2))) + '"', sh)

    # Получено
    pct_id = 165
    numfmts.append('<numFmt numFmtId="%d" formatCode="&quot;с налогом &quot;0%%"/>' % pct_id)
    vat_id = 166
    numfmts.append('<numFmt numFmtId="%d" formatCode="&quot;с налогом &quot;0%%&quot; + НДС 5%%&quot;"/>' % vat_id)
    meta = {'incPct': {}, 'incVat': {}}
    for r in INC_NAME_ROWS:
        ref = 'B%d' % r; sh = set_cell(sh, ref, '<c r="%s" s="%s"/>' % (ref, get_s(sh, ref)))
    for r in INC_ROWS:
        cs = get_s(sh, 'C%d' % r)
        sh = set_cell(sh, 'C%d' % r, '<c r="C%d" s="%s"/>' % (r, cs))
        pid = xf_with_fmt(cs, pct_id); meta['incPct'][r] = pid; meta['incVat'][r] = xf_with_fmt(cs, vat_id)
        sh = set_cell(sh, 'D%d' % r, '<c r="D%d" s="%d"/>' % (r, pid))
        sh = set_cell(sh, 'E%d' % r, '<c r="E%d" s="%d" t="str"><f>IF(C%d="","",C%d/(1-D%d))</f><v></v></c>' % (r, xf_with_fmt(cs, 4), r, r, r))

    st = st[:nf_m.start()] + '<numFmts count="%d">%s</numFmts>' % (len(numfmts), ''.join(numfmts)) + st[nf_m.end():]
    fonts_m = re.search(r'<fonts count="(\d+)"([^>]*)>(.*?)</fonts>', st, re.S)
    st = st[:fonts_m.start()] + '<fonts count="%d"%s>%s</fonts>' % (len(fonts), fonts_m.group(2), ''.join(fonts)) + st[fonts_m.end():]
    xfs_m = re.search(r'<cellXfs count="(\d+)">(.*?)</cellXfs>', st, re.S)
    st = st[:xfs_m.start()] + '<cellXfs count="%d">%s</cellXfs>' % (len(xfs), ''.join(xfs)) + st[xfs_m.end():]
    parts['xl/styles.xml'] = st; parts['xl/worksheets/sheet1.xml'] = sh
    return meta
