import json,base64
from PIL import Image
o=Image.open('/tmp/build/orig.jpg')
d=json.load(open('/tmp/build/data.json'))
d['base']='data:image/jpeg;base64,'+base64.b64encode(open('/tmp/build/base.jpg','rb').read()).decode()
d['orig']='data:image/jpeg;base64,'+base64.b64encode(open('/tmp/build/orig.jpg','rb').read()).decode()
t=open('/tmp/build/template.html',encoding='utf-8').read()
js=json.dumps(d,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')
t=t.replace('__DATA__',js).replace('__W__',str(o.size[0])).replace('__H__',str(o.size[1]))
open('/tmp/build/index.html','w',encoding='utf-8').write(t)
