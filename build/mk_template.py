import sys, json, zipfile, base64, re, openpyxl
src, out = sys.argv[1], sys.argv[2]
z = zipfile.ZipFile(src)
parts, bins = {}, {}
for n in z.namelist():
    if n == 'xl/calcChain.xml': continue
    b = z.read(n)
    if n.endswith('.bin'): bins[n] = base64.b64encode(b).decode(); continue
    s = b.decode('utf-8')
    if n == '[Content_Types].xml': s = s.replace('<Override PartName="/xl/calcChain.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.calcChain+xml"/>', '')
    if n == 'xl/_rels/workbook.xml.rels': s = re.sub(r'<Relationship Id="rId\d+" Type="[^"]*/calcChain" Target="calcChain.xml"/>', '', s)
    if n == 'xl/workbook.xml': s = s.replace('<calcPr calcId="191028"/>', '<calcPr calcId="191028" fullCalcOnLoad="1"/>')
    if n == 'xl/worksheets/sheet1.xml':
        for ref in ('C242','C245','C248','C251','C254'):
            s, k = re.subn(r'<c r="%s"( s="\d+")?[^>]*>(?:<v>[^<]*</v>)</c>' % ref, r'<c r="%s"\1/>' % ref, s); assert k == 1, ref
    parts[n] = s
assert 'calcChain' not in parts['[Content_Types].xml'] and 'calcChain' not in parts['xl/_rels/workbook.xml.rels'] and 'fullCalcOnLoad' in parts['xl/workbook.xml']
ws = openpyxl.load_workbook(src).active
def green(r):
    c = ws[f'E{r}'].fill.fgColor
    return ws[f'E{r}'].fill.fill_type == 'solid' and c.type == 'theme' and c.theme == 6
secs, pos, cur = [], [], None
for r in range(12, 240):
    b = ws[f'B{r}'].value
    b = b.strip() if isinstance(b, str) else b
    if green(r):
        if cur is None or cur['rows'] and False: pass
        pos.append({'r': r, 'n': b or '', 's': len(secs) - 1})
        secs[-1]['rows'].append(r)
    elif b and not str(b).startswith('Итого') and not str(b).startswith('статья'):
        if secs and not secs[-1]['rows']: secs.pop()
        secs.append({'n': b, 'rows': []})
secs = [s for s in secs if s['rows']]
# reindex
pos = []
for i, s in enumerate(secs):
    for r in s['rows']:
        b = ws[f'B{r}'].value
        pos.append({'r': r, 'n': (b.strip() if isinstance(b, str) else '') , 's': i})
json.dump({'parts': parts, 'bins': bins, 'sections': [s['n'] for s in secs], 'positions': pos}, open(out, 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(secs), [ (s['n'], s['rows'][0], s['rows'][-1], len(s['rows'])) for s in secs])
print('free', [p['r'] for p in pos if not p['n']])
