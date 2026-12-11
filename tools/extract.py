import pdfplumber, math, json, re, collections
p=pdfplumber.open('/tmp/w/d.pdf').pages[0]
X0,Y0,X1,Y1=290,72,1142,768  # crop window (pt)
def cen(o): return ((o['x0']+o['x1'])/2,(o['top']+o['bottom'])/2)
def dots(colv):
    cs=[]
    for o in p.curves:
        if len(o['pts'])==6 and o['fill'] and str(o.get('non_stroking_color'))==colv:
            x,y=cen(o)
            if x<300: continue  # legend
            if not any(abs(x-a)<1.5 and abs(y-b)<1.5 for a,b,_ in cs): cs.append((x,y,colv))
    return cs
red=dots('(1.0, 0.0, 0.0)'); green=dots('(0.0, 0.69, 0.314)')
allc=red+green
tris=[]
for c in p.curves:
    if len(c['pts']) in (4,5) and c['fill'] and str(c.get('non_stroking_color')) in ('(1.0, 0.0, 0.0)','(0.0, 0.69, 0.314)'):
        pts=c['pts'][:-1] if c['pts'][0]==c['pts'][-1] else c['pts']
        # tip = vertex farthest from others' centroid? use centroid
        tris.append((sum(q[0] for q in pts)/len(pts),sum(q[1] for q in pts)/len(pts)))
dirs=collections.defaultdict(list)
for tx,ty in tris:
    best=min(range(len(allc)),key=lambda i:math.dist((tx,ty),allc[i][:2]))
    d=math.dist((tx,ty),allc[best][:2])
    if d<25:
        dirs[best].append(round(math.degrees(math.atan2(ty-allc[best][1],tx-allc[best][0]))))
zones=[("漾泉館（溫水游泳池）",385,85,527,178),("悅聞樓（專科教室大樓）",600,85,935,188),
("國中教學大樓",392,188,530,306),("立志樓",530,188,650,306),("高一教學大樓",650,188,940,306),
("求真樓",920,280,1012,368),("台元館（體育館）",425,306,645,412),("向陽樓（高二教學大樓）",680,368,965,455),
("知行館",440,450,650,560),("五育台",405,478,452,522),("勤學樓（高三教學大樓）",800,485,1100,568),
("網球場",1040,568,1102,632),("行政樓",675,552,842,622),("藝采樓",840,612,1052,692),
("西側大樓",392,552,650,670),("圓形館（室內球場／停車場）",290,660,600,772),("大門警衛室",636,688,705,768)]
def zone(x,y):
    for n,a,b,c,d in zones:
        if a<=x<=c and b<=y<=d: return n
    best=min(zones,key=lambda z:math.dist((x,y),(min(max(x,z[1]),z[3]),min(max(y,z[2]),z[4]))))
    dd=math.dist((x,y),(min(max(x,best[1]),best[3]),min(max(y,best[2]),best[4])))
    return best[0]+"周邊" if dd<14 else "戶外／校園周邊"
# switches
rects=[r for r in p.rects if str(r.get('non_stroking_color')).startswith('(1.0, 0.753')]
rc=[]
for r in rects:
    c=cen(r)
    if c[0]<300: continue
    if not any(math.dist(c,q)<3 for q in rc): rc.append(c)
words=[w for w in p.extract_words() if re.fullmatch(r'\d\d-\d*',w['text'])]
sw=[]
for x,y in rc:
    w=min(words,key=lambda w:math.dist((x,y),cen(w)))
    lab=w['text']; 
    if lab.endswith('-'): lab+='?'
    sw.append({"id":lab,"x":round((x-X0)/(X1-X0),5),"y":round((y-Y0)/(Y1-Y0),5),"ports":int(lab.split('-')[0])+2,"zone":zone(x,y)})
cams=[]
order=[z[0] for z in zones]
def zkey(z):
    base=z.replace("周邊","")
    return order.index(base) if base in order else 99
for i,(x,y,col) in enumerate(allc):
    z=zone(x,y)
    s=min(sw,key=lambda s:math.dist((x,y),(s['x']*(X1-X0)+X0,s['y']*(Y1-Y0)+Y0)))
    cams.append({"x":round((x-X0)/(X1-X0),5),"y":round((y-Y0)/(Y1-Y0),5),"t":"new" if '(1.0' in col else "keep","zone":z,"dir":dirs.get(i,[]),"sw":s['id'],"_k":(0 if '(1.0' in col else 1,zkey(z),round(y/12),x)})
cams.sort(key=lambda c:c['_k'])
n=collections.Counter()
for c in cams:
    del c['_k']
    if c['t']=='new': n['C']+=1; c['id']="C%03d"%n['C']
    else: n['E']+=1; c['id']="E%02d"%n['E']
print(len(cams),n, sum(1 for c in cams if not c['dir']),'no dir')
print(collections.Counter(c['zone'] for c in cams).most_common())
print(sw)
json.dump({"cams":cams,"switches":sw,"crop":[X0,Y0,X1,Y1]},open('/tmp/build/data.json','w'),ensure_ascii=False)
