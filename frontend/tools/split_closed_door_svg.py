# Usage (from frontend/tools): python3 split_closed_door_svg.py <figma-export.svg> ../src/assets/stories/the_closed_door
# Made for Giovanni's "MacBook Pro 14 - 38" frame; for a new scene, change the layer numbers below.
"""Cuts Giovanni's Figma export into 4 small, animatable SVGs (scene + 3 answer cards).
Every moving part gets an id/class so the CSS can animate it."""
import xml.etree.ElementTree as ET, copy, sys, re, os
ns='http://www.w3.org/2000/svg'; N='{%s}'%ns
ET.register_namespace('', ns)
src=ET.parse(sys.argv[1]).getroot(); out=sys.argv[2]; os.makedirs(out, exist_ok=True)
top=list(src); defs=[e for e in top if e.tag==N+'defs'][0]
clips={c.get('id'):c for c in defs if c.tag==N+'clipPath'}

def strip_ns(s): return s.replace(' xmlns:ns0="http://www.w3.org/2000/svg"','').replace('ns0:','')

def regroup(g, parts, cls_whole):
    """g = clip group of one character. parts = {name: [indices]} -> wrap those paths (kept in place) in <g class=...>."""
    kids=list(g); new=ET.Element(N+'g', {'class': cls_whole})
    # inner wrapper so the clip-path does not move with the animation
    inner=ET.SubElement(new, N+'g', {'class':'cd-body'})
    taken={}
    for name,idx in parts.items():
        for i in idx: taken[i]=name
    made={}
    for i,k in enumerate(kids):
        name=taken.get(i)
        if name is None: inner.append(k); continue
        if name not in made:
            made[name]=ET.SubElement(inner, N+'g', {'class':name})
        made[name].append(k)
    for k in kids: g.remove(k)
    g.append(new)
    g.attrib.pop('clip-path', None)   # Figma's frame clip would cut off the moving boxes / pencil
    return g

ELENA_PARTS={'cd-boxes':[9,10,16,42], 'cd-head':list(range(23,42))}
TOMMASO_SIT_PARTS={'cd-pencil':list(range(15,29)), 'cd-head':list(range(31,43))}
TOMMASO_STAND_PARTS={'cd-head':list(range(34,44))}

def build(name, viewbox, items, prefix, fit='xMaxYMax slice'):
    used=set()
    svg=ET.Element(N+'svg',{'viewBox':viewbox,'fill':'none','preserveAspectRatio':fit})
    d=ET.SubElement(svg,N+'defs')
    body=ET.SubElement(svg,N+'g')
    for it in items: body.append(it)
    for el in svg.iter():
        cp=el.get('clip-path')
        if cp: used.add(re.search(r'#([^)]+)',cp).group(1))
    for cid in sorted(used): d.append(copy.deepcopy(clips[cid]))
    s=ET.tostring(svg,encoding='unicode')
    s=strip_ns(s)
    s=re.sub(r'(clip\d+)_749_1454', lambda m: f'{prefix}-{m.group(1)}', s)   # unique ids per file
    s=s.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" ',1) if 'xmlns=' not in s[:200] else s
    open(os.path.join(out,name),'w').write(s)
    return len(s)

def wrap(cls, *els):
    g=ET.Element(N+'g',{'class':cls})
    for e in els: g.append(copy.deepcopy(e))
    return g

# ---------- scene (top) ----------
floor=copy.deepcopy(top[8]); door=copy.deepcopy(top[9])
elena=regroup(copy.deepcopy(top[10]), ELENA_PARTS, 'cd-char cd-elena')
tom=regroup(copy.deepcopy(top[11]), TOMMASO_SIT_PARTS, 'cd-char cd-tommaso cd-tommaso-sitting')
thought=ET.Element(N+'g',{'class':'cd-thought'})
for i,e in enumerate([top[20],top[21],top[22]]):
    c=copy.deepcopy(e); c.set('class',f'cd-dot cd-dot-{i+1}'); thought.append(c)
# Elena comes before Tommaso: when the story starts she walks in from the left behind him
print('scene', build('scene.svg','150 395 1200 565',[floor, wrap('cd-door',door), elena, tom, thought],'sc','xMidYMax meet'))

# ---------- card A: competitor (Tommaso standing next to Elena) ----------
A=top[33]; Ag=[c for c in A if c.tag==N+'g']; Afloor=[c for c in A if c.tag==N+'path'][1]
Ael=regroup(copy.deepcopy(Ag[1]), ELENA_PARTS, 'cd-char cd-elena')
Atom=regroup(copy.deepcopy(Ag[2]), TOMMASO_STAND_PARTS, 'cd-char cd-tommaso')
print('A', build('option_A.svg','71 1249 651 637',[copy.deepcopy(Afloor), wrap('cd-door',Ag[0]), Atom, Ael],'oa'))

# ---------- card B: wrong (Tommaso keeps drawing) ----------
B=top[29]; Bg=[c for c in B if c.tag==N+'g']; Bfloor=[c for c in B if c.tag==N+'path'][1]
Bel=regroup(copy.deepcopy(Bg[1]), ELENA_PARTS, 'cd-char cd-elena')
Btom=regroup(copy.deepcopy(top[11]), TOMMASO_SIT_PARTS, 'cd-char cd-tommaso cd-tommaso-sitting')
Bplace=ET.Element(N+'g',{'transform':'translate(161.5 1003.3) scale(0.9)'}); Bplace.append(Btom)  # added: Tommaso is not in the Figma card
print('B', build('option_B.svg','380 1249 704 637',[copy.deepcopy(Bfloor), wrap('cd-door',Bg[0]), Bplace, Bel],'ob'))

# ---------- card C: right (door open, Elena walks in) ----------
C=top[31]; Cg=[c for c in C if c.tag==N+'g']; Cpaths=[c for c in C if c.tag==N+'path']
Cel=wrap('cd-char cd-elena cd-elena-walking', Cg[1]); Cel[0].attrib.pop('clip-path', None)
# Tommaso holds the door: same standing Tommaso, but the pencil is put down on the floor (his right hand is
# already at the height of the door's edge in Giovanni's drawing, so he now holds the open door)
Ctom=regroup(copy.deepcopy(Ag[2]), {'cd-head': list(range(34,44)), 'cd-pencil-down': list(range(12,26))}, 'cd-char cd-tommaso cd-tommaso-door')
for gg in Ctom.iter(N+'g'):
    if gg.get('class')=='cd-pencil-down':
        gg.set('transform','translate(-125 258) rotate(48 275 1545)')
Cplace=ET.Element(N+'g',{'transform':'translate(724 3)'}); Cplace.append(Ctom)   # added in code: Tommaso is not in this Figma picture
Cdoor=wrap('cd-door cd-door-open',Cg[0])
# the light purple door panel gets its own group, so it can swing open when the child hovers over picture C
Cinner=Cdoor[0]; Ckids=list(Cinner)
panel=ET.Element(N+'g',{'class':'cd-door-panel'})
for k in Ckids[1:3]: Cinner.remove(k); panel.append(k)
Cinner.append(panel)
print('C', build('option_C.svg','760 1249 687 637',[copy.deepcopy(Cpaths[1]), Cdoor, copy.deepcopy(Cpaths[-1]), Cplace, Cel],'oc'))
