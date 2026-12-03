"""Editable section tracing of the supplied reference, without price badges."""
import json, math
from pathlib import Path
from xml.etree import ElementTree as E
OUT=Path(__file__).resolve().parents[1]/'public'/'seatmaps'
NS='http://www.w3.org/2000/svg'
E.register_namespace('',NS)
s=E.Element('{%s}svg'%NS,{'width':'1462','height':'1100','viewBox':'0 0 1462 1100','id':'JOHAN-CRUIJFF-ARENA','role':'img'})
def el(p,t,**a):return E.SubElement(p,'{%s}%s'%(NS,t),{k.replace('_','-'):str(v) for k,v in a.items()})
def txt(p,t,x,y,**a):
    n=el(p,'text',x=x,y=y,font_family='Arial',font_size=14,text_anchor='middle',fill='#595959',**a);n.text=t;return n
el(s,'title').text='Johan Cruijff ArenA — sơ đồ khu'
el(s,'desc').text='Traced reference, no prices. Approximate boundaries; no individual seat data.'
el(s,'rect',width=1462,height=1100,fill='#fcfcfc')
def contour(x,y,w,h,rx,ry):
    pts=[]
    def line(a,b):
        for i in range(100):
            t=i/100;pts.append((a[0]*(1-t)+b[0]*t,a[1]*(1-t)+b[1]*t))
    def arc(cx,cy,start):
        for i in range(160):
            t=start+math.pi/2*i/160;pts.append((cx+rx*math.cos(t),cy+ry*math.sin(t)))
    line((x+rx,y),(x+w-rx,y));arc(x+w-rx,y+ry,-math.pi/2)
    line((x+w,y+ry),(x+w,y+h-ry));arc(x+w-rx,y+h-ry,0)
    line((x+w-rx,y+h),(x+rx,y+h));arc(x+rx,y+h-ry,math.pi/2)
    line((x,y+h-ry),(x,y+ry));arc(x+rx,y+ry,math.pi)
    return pts
def near(ps,p):return min(range(len(ps)),key=lambda i:(ps[i][0]-p[0])**2+(ps[i][1]-p[1])**2)
def seg(ps,a,b):
    i,j=near(ps,a),near(ps,b);return ps[i:j+1] if j>=i else ps[i:]+ps[:j+1]
def d(ps):
    # Remove redundant straight points and simplify curves below half a pixel.
    def simplify(points):
        if len(points)<3:return points
        a,b=points[0],points[-1];dx,dy=b[0]-a[0],b[1]-a[1];den=math.hypot(dx,dy)
        distances=[abs(dy*(x-a[0])-dx*(y-a[1]))/den if den else math.hypot(x-a[0],y-a[1]) for x,y in points]
        i=max(range(len(points)),key=distances.__getitem__)
        return simplify(points[:i+1])[:-1]+simplify(points[i:]) if distances[i]>.25 else [a,b]
    return 'M'+'L'.join(f'{x:.1f},{y:.1f}' for x,y in simplify(ps))+'Z'
def pairs(raw):return [tuple(map(float,v.split(','))) for v in raw.split()]
def inside(p,poly):
    x,y=p;hit=False
    for a,b in zip(poly,poly[1:]+poly[:1]):
        if (a[1]>y)!=(b[1]>y) and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]:hit=not hit
    return hit
def difference(subject,cutter):
    """Split both boundaries at crossings; stitch actual remaining outlines."""
    def area(ps):return sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(ps,ps[1:]+ps[:1]))
    if area(subject)<0:subject=list(reversed(subject))
    if area(cutter)<0:cutter=list(reversed(cutter))
    def fragments(poly,other,keep_inside):
        result=[]
        for a,b in zip(poly,poly[1:]+poly[:1]):
            dx,dy=b[0]-a[0],b[1]-a[1];ts=[0.,1.]
            for c,e in zip(other,other[1:]+other[:1]):
                ex,ey=e[0]-c[0],e[1]-c[1];den=dx*ey-dy*ex
                if abs(den)<1e-10:continue
                cx,cy=c[0]-a[0],c[1]-a[1]
                t=(cx*ey-cy*ex)/den;u=(cx*dy-cy*dx)/den
                if -1e-9<=t<=1+1e-9 and -1e-9<=u<=1+1e-9:ts.append(max(0.,min(1.,t)))
            ts=sorted(set(round(t,10) for t in ts))
            for t,u in zip(ts,ts[1:]):
                if u-t<1e-8:continue
                mid=(a[0]+dx*(t+u)/2,a[1]+dy*(t+u)/2)
                if inside(mid,other)==keep_inside:
                    ends=[(round(a[0]+dx*v,6),round(a[1]+dy*v,6)) for v in [t,u]]
                    result.append(tuple(reversed(ends)) if keep_inside else tuple(ends))
        return result
    edges=fragments(subject,cutter,False)+fragments(cutter,subject,True)
    loops=[]
    while edges:
        a,b=edges.pop();loop=[a,b]
        while math.dist(loop[-1],loop[0])>1e-4:
            matches=[(i,e) for i,e in enumerate(edges) if math.dist(e[0],loop[-1])<1e-4]
            if not matches:raise ValueError('Open polygon after aisle subtraction')
            i,e=matches[0];edges.pop(i);loop.append(e[1])
        loops.append(loop[:-1])
    return loops
# Aisles extend from the unseated center into the bowl. They are subtracted
# from section polygons; no white overlay, mask or hidden boundary remains.
corner=pairs('390,342 418,377 500,400 450,490 392,435 369,416 389,389 367,363')
cuts=[corner,[(1470-x,y) for x,y in corner],[(x,1100-y) for x,y in corner],[(1470-x,1100-y) for x,y in corner],pairs('696,750 772,750 772,792.9 696,792.9')]
uo=contour(44,36,1382,1024,440,430);ui=contour(180,178,1110,746,350,300)
lo=contour(209,183,1051,697,290,281);li=contour(340,313,790,480,160,135);fi=contour(368,342,734,423,132,108)
el(s,'path',d='M14,454C19,282 104,160 242,69L313,34 397,11 455,5H1019L1082,13 1161,36C1338,116 1452,278 1457,454V651C1456,886 1345,1029 1101,1080L1043,1090H435C209,1071 34,929 14,680Z',fill='none',stroke='#b2b2b2',stroke_width=2)
mapping=[]
def ring(name,level,op,ip,codes,oc,ic,labels):
    oc,ic,labels=map(pairs,[oc,ic,labels]);codes=codes.split();assert len(codes)==len(oc)==len(ic)==len(labels)
    g=el(s,'g',id=name)
    for i,(c,(x,y)) in enumerate(zip(codes,labels)):
        j=(i+1)%len(codes);z=f'{c}-T{level}'
        polygons=[seg(op,oc[i],oc[j])+list(reversed(seg(ip,ic[i],ic[j])))]
        if level!=4:
            for cut in cuts:polygons=[part for poly in polygons for part in difference(poly,cut)]
        n=el(g,'path',id=f'ZONE__{z}__SEATED',d=' '.join(d(poly) for poly in polygons),fill='#e8e7e9',stroke='#adadb0',stroke_width=.85)
        el(n,'title').text='Khu '+c;txt(g,c,x,y,id=f'LABEL__{z}');el(g,'g',id=f'CONTENT__{z}')
        mapping.append(dict(sectionCode=c,svgZoneCode=z,svgId=f'ZONE__{z}__SEATED',referenceCenter2d=dict(x=x,y=y-5),meshNames=[],cameraPosition=None,cameraTarget=None,status='unmapped'))
ring('UPPER-TIER',4,uo,ui,
'419 420 421 422 423 424 425 426 427 428 429 430 401 402 403 404 405 406 407 408 409 410 411 413 414 415 416 417 418',
'431,38 581,36 731,36 889,36 1047,40 1124,57 1260,130 1362,270 1407,350 1426,438 1426,672 1402,755 1362,859 1266,965 1120,1046 1044,1059 887,1060 735,1060 585,1060 431,1057 346,1038 210,965 114,868 44,667 45,435 61,346 93,270 233,111 349,57',
'445,178 581,178 731,178 889,178 1030,179 1083,191 1178,239 1255,333 1280,390 1290,447 1290,655 1278,716 1254,793 1178,873 1030,923 984,924 887,924 735,924 585,924 445,923 390,910 292,875 218,802 180,658 180,450 192,391 214,335 308,229 386,191',
'509,110 657,110 810,110 964,110 1072,116 1166,151 1276,243 1336,340 1357,410 1359,558 1356,706 1331,786 1269,876 1167,957 1068,994 959,998 811,997 661,997 511,997 400,994 300,955 203,879 142,791 110,558 114,409 135,337 204,233 316,145 401,116')
ring('LOWER-TIER',1,lo,li,
'119 120 121 122 123 124 125 126 127 128 129 101 102 103 104 105 106 107 108 110 111 112 113 114 115 116 117 118',
'465,180 609,179 735,179 860,179 985,181 1071,202 1158,303 1250,403 1260,522 1260,607 1245,709 1170,826 1087,868 980,878 895,880 811,880 734,880 655,880 585,880 495,879 390,848 289,826 222,708 209,584 209,505 221,402 299,294 429,207',
'495,313 609,313 735,313 860,313 973,314 1027,329 1086,379 1121,440 1130,522 1130,607 1119,669 1071,735 1039,771 974,791 895,793 811,793 734,793 655,793 585,793 501,790 434,773 385,735 349,669 340,584 340,505 349,446 395,379 462,328',
'545,249 672,251 798,251 920,251 1015,254 1089,298 1170,373 1197,475 1195,570 1197,654 1169,744 1092,798 1020,833 937,841 853,841 774,841 696,841 620,841 543,841 455,834 379,799 301,745 273,643 274,550 273,467 300,374 389,293 462,254')
ring('PITCHSIDE-TIER',0,li,fi,
'019 020 021 022 023 024 025 026 027 028 001 002 003 004 005 006 007 008 010 011 012 013 014 015 016 017 018',
'495,313 609,313 735,313 860,313 973,314 1027,329 1086,379 1121,440 1130,522 1130,607 1092,721 1039,771 974,791 895,793 811,793 734,793 655,793 585,793 501,790 434,773 385,735 349,669 340,584 340,505 349,446 395,379 462,328',
'500,342 609,342 735,342 860,342 970,342 1013,351 1064,393 1096,447 1102,522 1102,607 1071,703 1028,746 971,765 895,765 811,765 734,765 655,765 585,765 501,764 449,751 409,716 375,663 368,584 368,505 376,454 416,400 471,354',
'554,333 672,333 797,333 916,333 994,338 1040,357 1101,425 1116,487 1116,570 1114,642 1048,754 1004,775 934,784 853,783 792,783 675,784 620,784 544,784 470,778 425,756 370,694 355,631 355,550 355,479 369,425 437,354 482,337')
boxes=el(s,'g',id='HOSPITALITY',fill='#e8e7e9',stroke='#adadb0',stroke_width=.8)
el(boxes,'path',d='M300,294L284,277 306,257 322,274Z')
mid=contour(198,172,1073,724,301,297)
outside=contour(187,161,1095,752,312,314)
def band(outer,inner,a,b,identifier):
    el(boxes,'path',id=identifier,d=d(seg(outer,a,b)+list(reversed(seg(inner,a,b)))))
band(mid,lo,(1170,806),(300,807),'SKYBOX-INNER-BAND')
band(outside,mid,(1170,806),(985,913),'SKYBOX-300-307')
band(outside,mid,(985,913),(810,913),'SKYBOX-308-315')
band(outside,mid,(655,913),(495,913),'SKYBOX-316-323')
band(outside,mid,(495,913),(300,807),'SKYBOX-324-331')
el(boxes,'rect',id='SKYBOX-350',x=700,y=896,width=110,height=22)
# Subdivision of the upper strip for the royal loge and corner boxes.
for x in [495,655,810,985]:
    a=mid[near(mid,(x,896))];b=lo[near(lo,(x,880))]
    el(boxes,'line',x1=a[0],y1=a[1],x2=b[0],y2=b[1])
h=el(s,'g',id='HOSPITALITY-LABELS')
for t,x,y in [('CAFE JOHAN',367,233),('601',304,282),('SKYBOXEN',1110,230),('608 T/M 613',1110,247),('614 & 514',1160,287),('SKYBOXEN',392,865),('324 TM 331',392,881),('SKYBOXEN',574,901),('316 TM 323',574,917),('KONINKLIJKE LOGE',733,892),('SKYBOX 350',755,912),('SKYBOXEN',896,901),('308 TM 315',896,917),('SKYBOXEN',1080,865),('300 TM 307',1080,881)]:txt(h,t,x,y)
p=el(s,'g',id='PITCH',pointer_events='none')
el(p,'rect',x=452,y=352,width=568,height=394,rx=44,fill='#2d9d49')
for i in range(20):el(p,'rect',x=484+i*25.2,y=385,width=25.2,height=328,fill='#409e50' if i%2==0 else '#278443')
l=el(p,'g',fill='none',stroke='#c9e7bf',stroke_width=1.5)
el(l,'rect',x=484,y=385,width=504,height=328);el(l,'line',x1=736,y1=385,x2=736,y2=713);el(l,'ellipse',cx=736,cy=549,rx=44,ry=45)
for x,sx,spot,arc in [(484,484,536,'M564,514Q596,549 564,584'),(908,963,935,'M908,514Q876,549 908,584')]:
    el(l,'rect',x=x,y=452,width=80,height=193);el(l,'rect',x=sx,y=502,width=25,height=94);el(l,'path',d=arc);el(p,'circle',cx=spot,cy=549,r=3,fill='#fff')
el(p,'path',d='M721,532H750L754,539Q747,542 754,549L751,565H721L718,558Q725,553 718,548Z',fill='#fff')
E.ElementTree(s).write(OUT/'johan-cruijff-arena.svg',encoding='utf-8',xml_declaration=True)
mp=OUT/'johan-cruijff-arena.mapping.json';old={z['svgZoneCode']:z for z in json.loads(mp.read_text(encoding='utf-8'))['zones']} if mp.exists() else {}
for z in mapping:
    for k in ['meshNames','cameraPosition','cameraTarget','status']:
        if k in old.get(z['svgZoneCode'],{}):z[k]=old[z['svgZoneCode']][k]
mp.write_text(json.dumps(dict(version=2,venue='Johan Cruijff ArenA',geometry='traced-reference',note='Approximate image tracing. T0/T1/T4 are grouping codes, not verified floor numbers. No seat-level data.',zones=mapping),ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
ids=[n.attrib['id'] for n in s.iter() if 'id' in n.attrib]
assert len(ids)==len(set(ids)) and len(mapping)==84
print('Rebuilt 84 sections; unique IDs verified; no price badges; 3D mapping retained.')
