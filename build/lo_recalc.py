import sys, time, subprocess, uno
from com.sun.star.beans import PropertyValue
src, dst = sys.argv[1], sys.argv[2]
p = subprocess.Popen(['soffice','--headless','--invisible','--norestore','--accept=socket,host=localhost,port=2002;urp;'])
ctx=None
for i in range(60):
    try:
        lc = uno.getComponentContext(); r = lc.ServiceManager.createInstanceWithContext('com.sun.star.bridge.UnoUrlResolver', lc)
        ctx = r.resolve('uno:socket,host=localhost,port=2002;urp;StarOffice.ComponentContext'); break
    except Exception: time.sleep(1)
d = ctx.ServiceManager.createInstanceWithContext('com.sun.star.frame.Desktop', ctx)
pv = PropertyValue(); pv.Name='Hidden'; pv.Value=True
doc = d.loadComponentFromURL('file://'+src, '_blank', 0, (pv,))
doc.calculateAll()
f = PropertyValue(); f.Name='FilterName'; f.Value='Calc MS Excel 2007 XML'
doc.storeToURL('file://'+dst, (f,)); doc.close(True)
try: d.terminate()
except Exception: pass
p.wait(timeout=30)
