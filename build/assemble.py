import sys,re,os
d=os.path.dirname(os.path.abspath(__file__)); app=os.path.join(d,'..','app') if len(sys.argv)<2 else sys.argv[1]
css=open(f'{d}/base.css').read()+open(f'{d}/extra.css').read(); js=open(f'{d}/app.js').read()
h=open(f'{app}/index.html').read()
h=re.sub(r'(/\* Liquid Glass, как в «Шаблон 2\.0».*?\*/\n).*?</style>', lambda m:m.group(1)+css+'</style>', h, flags=re.S)
h=re.sub(r'(<script src="xlsx-export.js"></script>\n<script>\n).*?</script>', lambda m:m.group(1)+js+'</script>', h, flags=re.S)
open(f'{app}/index.html','w').write(h)
