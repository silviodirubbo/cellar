# Builds the self-contained graphic slides of a chapter feed carousel
# (1080x1350). Generalised from rhone-chapter/src/build.py: everything that
# was Rhône-specific now lives in CHAPTER and GROUPS below, and the chapter
# name, numeral and colour are read from _chapters/<slug>.md.
# Fonts and bottle cutouts are embedded as base64 so nothing loads over the
# network. Tasting titles, dates and wine data come from _data/tastings.yml
# via wines.py, never retyped here.
# Fonts come from the @fontsource npm packages
# (npm i @fontsource/cormorant-garamond @fontsource/dm-mono), found via
# FONTSOURCE_DIR or ./node_modules/@fontsource/.
#
#   python3 key.py     cut the bottles into src/bottles/
#   python3 build.py   write the slide HTML into src/
#   node render.js     render the PNGs one folder up
import base64, os, sys, html
HERE=os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0,HERE)

from chapter import CHAPTER, GROUPS, ORDER, POS

import wines
from key import bottle_name

FS=os.environ.get('FONTSOURCE_DIR','node_modules/@fontsource').rstrip('/')+'/'
def b64(p): return base64.b64encode(open(p,'rb').read()).decode()
def esc(s): return html.escape(str(s),quote=True)
def face(fam,path,w,st):
    return f"@font-face{{font-family:'{fam}';src:url(data:font/woff2;base64,{b64(FS+path)}) format('woff2');font-weight:{w};font-style:{st};}}"

def fonts():
    return '\n'.join([
        face('Cormorant Garamond',f'cormorant-garamond/files/cormorant-garamond-latin-{w}-{s}.woff2',w,s)
        for w in (300,400,500) for s in ('normal','italic')]+[
        face('DM Mono',f'dm-mono/files/dm-mono-latin-{w}-normal.woff2',w,'normal') for w in (300,400)])

def base_css(colour):
    # Text on the chapter colour: warm white on #5B6670 is 5.7:1. The Rhône
    # slides set secondary text at 55% warm white, which on this lighter
    # colour would be 2.9:1, so secondary text here is 85% (4.7:1). Only text
    # colours change; the chapter colour itself is used as given.
    return f"""
:root{{--warm-white:#FDFCFA;--off-white:#F7F5F0;--ink:#1A1814;--ink-mid:#4A4640;
--ink-light:#8A8480;--green:#2C4A3E;--gold:#8B6914;--rule:#E2DED8;--chapter:{colour};
--on-2:rgba(253,252,250,.85);--on-rule:rgba(253,252,250,.30);
--serif:'Cormorant Garamond',Georgia,serif;--mono:'DM Mono',ui-monospace,monospace;
--m:76px;}}
*{{margin:0;padding:0;box-sizing:border-box;}}
html,body{{width:1080px;height:1350px;overflow:hidden;}}
.slide{{position:relative;width:1080px;height:1350px;overflow:hidden;font-family:var(--serif);
  -webkit-font-smoothing:antialiased;}}
.mark{{position:absolute;top:var(--m);left:var(--m);display:flex;align-items:center;gap:14px;}}
.mark svg{{display:block;}}
.mark span{{font-family:var(--serif);font-style:italic;font-weight:400;font-size:28px;line-height:1;}}
.eyebrow{{font-family:var(--mono);font-weight:400;font-size:15px;letter-spacing:.2em;text-transform:uppercase;line-height:1.4;}}
.slide--dark{{background:var(--chapter);color:var(--warm-white);}}
.slide--dark .eyebrow{{color:var(--on-2);}}
.slide--light{{background:var(--off-white);color:var(--ink);}}
.slide--light .eyebrow{{color:var(--ink-mid);}}
.top{{position:absolute;top:var(--m);right:var(--m);height:28px;display:flex;align-items:center;}}
"""

def mark(dark):
    # Nav geometry (three r13 circles at cx 16/48/80). On the chapter colour
    # the middle circle takes a warm-white fill, as on the Rhône slides.
    if dark: stroke,mid,text='rgba(253,252,250,.6)','rgba(253,252,250,.85)','#FDFCFA'
    else:    stroke,mid,text='#1A1814','#2C4A3E','#1A1814'
    return f"""<div class="mark">
  <svg width="48" height="16" viewBox="0 0 96 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <circle cx="16" cy="16" r="13" stroke="{stroke}" stroke-width="1.4"/>
    <circle cx="48" cy="16" r="13" fill="{mid}"/>
    <circle cx="80" cy="16" r="13" stroke="{stroke}" stroke-width="1.4"/>
  </svg>
  <span style="color:{text}">Cellar.</span>
</div>"""

def page(title, css, body, colour):
    return f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>{esc(title)}</title>
<style>
{fonts()}
{base_css(colour)}
{css}
</style></head><body>
{body}
</body></html>
"""

NUMWORDS={1:'One',2:'Two',3:'Three',4:'Four',5:'Five',6:'Six',7:'Seven',8:'Eight',9:'Nine',10:'Ten',11:'Eleven',12:'Twelve'}
def day(d): return f"{d.day} {d.strftime('%b').upper()}"
def wines_word(n): return f"{n} wine" if n==1 else f"{n} wines"

# ---------------------------------------------------------------- data
CH=wines.chapter(CHAPTER['slug'])
assert CH['color'].upper()==CHAPTER['expect_colour'], CH['color']
NAME,NUMERAL,COLOUR=CH['title'],CH['numeral'],CH['color']
T=wines.load(CHAPTER['slug'],ORDER)
BY={t['slug']:t for t in T}
for t in T: assert t['status']=='past' and not t.get('date_tbd'), t['slug']
# West to east must also be the order they were poured; if a date moves,
# this stops the build rather than letting the river slide disagree with it.
assert [t['date'] for t in T]==sorted(t['date'] for t in T), 'river order is not date order'
ALL=[w for t in T for w in t['wines']]
INDEX={s:i+1 for i,s in enumerate(ORDER)}

# ---------------------------------------------------------------- cover
COVER_CSS="""
.cover{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;}
.cover h1{font-style:italic;font-weight:300;font-size:176px;line-height:1;letter-spacing:-.005em;}
.cover .eyebrow{margin-top:44px;font-size:17px;letter-spacing:.32em;}
"""
COVER=f"""<div class="slide slide--dark">
{mark(True)}
<div class="cover">
  <h1>{esc(NAME)}</h1>
  <div class="eyebrow">Chapter {esc(NUMERAL)}</div>
</div>
</div>"""

# ---------------------------------------------------------------- river
# Not in the current carousel (the two map slides took its place); kept so
# it can return, by adding river=<position> to POS in chapter.py.
# Six evenly spaced points on a straight hairline. Spacing is even on
# purpose: it shows order along the river, not distance. Labels of the
# western half sit above the line, the eastern half below, stepped so that
# no leader line crosses a label: the first label is furthest above, the
# last furthest below.
LINE_Y=800; X0,X1=116,964; ROW=142; GAP=58
RIVER_CSS=f"""
.head{{position:absolute;left:var(--m);right:var(--m);top:196px;}}
.head h2{{font-weight:300;font-style:italic;font-size:64px;line-height:1.1;margin-top:22px;}}
.line{{position:absolute;left:var(--m);right:var(--m);top:{LINE_Y}px;height:1px;background:rgba(253,252,250,.5);}}
.pt{{position:absolute;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;background:var(--warm-white);}}
.lead{{position:absolute;width:1px;background:var(--on-rule);}}
.lab{{position:absolute;white-space:nowrap;}}
.lab.r{{text-align:right;transform:translateX(-100%);}}
.lab .t{{font-weight:400;font-size:42px;line-height:1.05;margin-top:8px;}}
.lab .d{{margin-top:10px;}}
.end{{position:absolute;font-size:13px;letter-spacing:.24em;}}
"""
def river():
    n=len(T); xs=[X0+i*(X1-X0)/(n-1) for i in range(n)]
    half=n//2; parts=[]
    for i,t in enumerate(T):
        x=xs[i]; above=i<half
        row=(half-1-i) if above else (i-half)
        lab=(f'<div class="eyebrow">{INDEX[t["slug"]]:02d} · {esc(t["region"])}</div>'
             f'<div class="t">{esc(t["title"])}</div>'
             f'<div class="eyebrow d">{day(t["date"])}</div>')
        if above:
            bottom=LINE_Y-GAP-row*ROW            # label bottom edge
            parts.append(f'<div class="lead" style="left:{x:.1f}px;top:{bottom+12}px;height:{LINE_Y-bottom-12}px"></div>')
            parts.append(f'<div class="lab" style="left:{x:.1f}px;bottom:{1350-bottom}px">{lab}</div>')
        else:
            top=LINE_Y+GAP+row*ROW
            parts.append(f'<div class="lead" style="left:{x:.1f}px;top:{LINE_Y}px;height:{top-12-LINE_Y}px"></div>')
            parts.append(f'<div class="lab r" style="left:{x+1:.1f}px;top:{top}px">{lab}</div>')
        parts.append(f'<div class="pt" style="left:{x+.5:.1f}px;top:{LINE_Y+.5}px"></div>')
    w,e=CHAPTER['river_ends']
    parts.append(f'<div class="eyebrow end" style="left:76px;top:{LINE_Y+22}px">{esc(w)}</div>')
    parts.append(f'<div class="eyebrow end" style="right:76px;top:{LINE_Y-22-18}px">{esc(e)}</div>')
    return f"""<div class="slide slide--dark">
{mark(True)}
<div class="head">
  <div class="eyebrow">{esc(NAME)} · Chapter {esc(NUMERAL)}</div>
  <h2>{esc(CHAPTER['river_title'])}</h2>
</div>
<div class="line"></div>
{''.join(parts)}
</div>"""

# ---------------------------------------------------------------- group lists
# Same hairline-row layout as the Rhône Northern and Southern Rhône slides,
# plus one quiet mono line per tasting: date and number of wines.
LIST_CSS="""
.section{position:absolute;left:var(--m);right:var(--m);top:50%;transform:translateY(-50%);}
.section > .eyebrow{display:flex;align-items:center;gap:22px;}
.section > .eyebrow::after{content:'';width:88px;height:1px;background:var(--on-rule);}
.section ol{list-style:none;margin-top:48px;border-top:1px solid var(--on-rule);}
.section li{padding:32px 0 34px;border-bottom:1px solid var(--on-rule);}
.section li .t{font-weight:300;font-size:60px;line-height:1.1;}
.section li .eyebrow{margin-top:14px;}
"""
def group_list(label, slugs):
    items=''.join(f'<li><div class="t">{esc(BY[s]["title"])}</div>'
                  f'<div class="eyebrow">{day(BY[s]["date"])} · {wines_word(len(BY[s]["wines"]))}</div></li>'
                  for s in slugs)
    return f"""<div class="slide slide--dark">
{mark(True)}
<div class="section">
  <div class="eyebrow">{esc(label)}</div>
  <ol>{items}</ol>
</div>
</div>"""

# ---------------------------------------------------------------- closing
# The headline breaks after its comma, as the Rhône one does.
CLOSE_CSS="""
.body{position:absolute;left:var(--m);right:var(--m);top:50%;transform:translateY(-46%);}
.body h2{font-weight:300;font-style:italic;font-size:76px;line-height:1.12;letter-spacing:-.005em;
  margin-top:40px;max-width:880px;}
.body .rule{width:88px;height:1px;background:var(--on-rule);margin:56px 0 40px;}
.body a{font-family:var(--mono);font-weight:400;font-size:18px;letter-spacing:.14em;text-transform:uppercase;
  color:var(--warm-white);text-decoration:underline;text-decoration-thickness:1px;
  text-underline-offset:10px;text-decoration-color:rgba(253,252,250,.6);}
"""
CLOSE=f"""<div class="slide slide--dark">
{mark(True)}
<div class="body">
  <div class="eyebrow">{esc(NAME)} · Chapter {esc(NUMERAL)} complete</div>
  <h2>{',<br>'.join(esc(p) for p in CHAPTER['closing'].format(n=NUMWORDS[len(T)]).split(', ',1))}</h2>
  <div class="rule"></div>
  <a>silviodirubbo.github.io/cellar</a>
</div>
</div>"""

# ---------------------------------------------------------------- map
# The Loire overview map the chapter decks share (assets/tastings/muscadet/
# map_loire.jpg), run as one panorama across two consecutive slides, so it
# reads as a single map when swiped. The map itself is not altered; it is
# only cropped to drop a stray UI card at its right edge (x >= 2068) and the
# half-cut ocean label along the bottom. It is multiplied onto the off-white
# so its white ground takes the slide colour.
# The panorama is 2160px wide (two slides). Its scale is set so the seam
# between the slides falls at map x = MAP_SEAM, between Chinon (04) and
# Vouvray (05), so no marker is cut in two; the map starts at the 76px
# margin of the first slide and its white eastern edge ends short of the
# second slide's margin.
# Numbered markers sit on the six tastings' appellations, in map pixels;
# check them against the rendered slides whenever the map changes.
MAP_SRC=os.path.join(wines.REPO,'assets','tastings','muscadet','map_loire.jpg')
MAP_CROP=(0,0,2060,905)
MAP_PTS={'muscadet':(440,478),'savennieres-bonnezeaux':(688,338),'saumur-champigny':(928,452),
         'chinon-bourgueil':(1012,452),'vouvray-montlouis':(1236,312),'sancerre-pouilly-fume':(1962,478)}
MAP_SEAM=1110
MAP_L=76
MAP_S=(1080-MAP_L)/(MAP_SEAM-MAP_CROP[0])
MAP_W=round((MAP_CROP[2]-MAP_CROP[0])*MAP_S); MAP_H=round((MAP_CROP[3]-MAP_CROP[1])*MAP_S)
MAP_TOP=408
assert 1080+76 < MAP_L+MAP_W <= 2160-76, 'panorama must end inside the second slide margin'
def map_png():
    from PIL import Image
    import io
    im=Image.open(MAP_SRC).convert('RGB').crop(MAP_CROP)
    buf=io.BytesIO(); im.save(buf,'JPEG',quality=92); return base64.b64encode(buf.getvalue()).decode()
MAP_CSS=f"""
.head{{position:absolute;left:var(--m);right:var(--m);top:196px;}}
.head h2{{font-weight:300;font-style:italic;font-size:64px;line-height:1.1;margin-top:22px;}}
.pano{{position:absolute;top:{MAP_TOP}px;width:{MAP_W}px;height:{MAP_H}px;}}
.pano img{{display:block;width:100%;height:100%;mix-blend-mode:multiply;}}
.mk{{position:absolute;width:30px;height:30px;margin:-15px 0 0 -15px;border-radius:50%;background:var(--chapter);
  color:var(--warm-white);font-family:var(--mono);font-size:13px;letter-spacing:0;display:flex;align-items:center;justify-content:center;
  box-shadow:0 0 0 1.5px var(--warm-white);}}
.legend{{position:absolute;left:var(--m);right:var(--m);top:196px;
  display:grid;grid-template-columns:1fr 1fr;grid-auto-flow:column;grid-template-rows:repeat(3,auto);column-gap:40px;
  border-top:1px solid var(--rule);}}
.legend div{{display:flex;align-items:baseline;gap:18px;padding:9px 0 8px;border-bottom:1px solid var(--rule);}}
.legend .eyebrow{{width:28px;flex:none;color:var(--ink-mid);}}
.legend .t{{font-weight:400;font-size:28px;line-height:1.1;}}
"""
MAP_B64=None
def map_slide(part):
    """part 0: west half with the title; part 1: east half with the key."""
    global MAP_B64
    if MAP_B64 is None: MAP_B64=map_png()
    mk=''.join(f'<div class="mk" style="left:{(MAP_PTS[t["slug"]][0]-MAP_CROP[0])*MAP_S:.1f}px;top:{(MAP_PTS[t["slug"]][1]-MAP_CROP[1])*MAP_S:.1f}px">{INDEX[t["slug"]]:02d}</div>' for t in T)
    for t in T:   # no marker may straddle the seam
        x=MAP_L+(MAP_PTS[t['slug']][0]-MAP_CROP[0])*MAP_S
        assert abs(x-1080)>60, f'marker {t["slug"]} too close to the seam'
    pano=f'<div class="pano" style="left:{MAP_L-1080*part}px"><img data-bleed src="data:image/jpeg;base64,{MAP_B64}" alt="Loire valley wine map">{mk}</div>'
    if part==0:
        top=f"""<div class="head">
  <div class="eyebrow">{esc(NAME)} · Chapter {esc(NUMERAL)}</div>
  <h2>{esc(CHAPTER['map_title'])}</h2>
</div>"""
    else:
        top='<div class="legend">'+''.join(f'<div><span class="eyebrow">{INDEX[t["slug"]]:02d}</span><span class="t">{esc(t["title"])}</span></div>' for t in T)+'</div>'
    return f"""<div class="slide slide--light">
{mark(False)}
{top}
{pano}
</div>"""

# ---------------------------------------------------------------- bottles
# Every bottle of the chapter on one slide, in river order, as on the Rhône
# post. 24 wines in 6 columns make four full rows; if the count ever leaves
# a short last row, it is centred. Type is larger than on the Rhône grid
# (producer 16px mono, name 22px serif, against 12px and 20px there); long
# names wrap instead of shrinking.
COLS=6; BH=122
BOTTLE_CSS=f"""
.top .eyebrow{{color:var(--ink-mid);}}
.grid{{position:absolute;left:var(--m);right:var(--m);top:146px;bottom:62px;
  display:grid;grid-template-columns:repeat({COLS},1fr);column-gap:10px;}}
.b{{width:100%;height:{BH}px;display:flex;align-items:flex-end;justify-content:center;
  border-bottom:1px solid var(--rule);}}
.b img{{display:block;height:100%;width:auto;max-width:92%;object-fit:contain;
  filter:drop-shadow(0 4px 8px rgba(26,24,20,.10));}}
.p{{font-family:var(--mono);font-size:16px;letter-spacing:.02em;line-height:1.2;text-transform:uppercase;
  color:var(--ink-mid);margin-top:10px;text-align:center;}}
.n{{font-weight:400;font-size:22px;line-height:1.05;margin-top:4px;text-align:center;color:var(--ink);}}
.v{{font-family:var(--mono);font-size:15px;letter-spacing:.06em;color:var(--ink-mid);margin-top:4px;text-align:center;}}
"""
def bottles():
    n=len(ALL); rows=-(-n//COLS); rem=n%COLS
    items=[]
    for i,w in enumerate(ALL):
        r,c=divmod(i,COLS); c+=1
        if rem and r==rows-1: c+= (COLS-rem)//2
        g=5*r   # four rows per bottle row, plus the spacer row before it
        img=b64(os.path.join(HERE,'bottles',bottle_name(w['path'])))
        items.append(f'<div class="b" style="grid-column:{c};grid-row:{g+1}"><img src="data:image/png;base64,{img}" alt="{esc(w["producer"])} {esc(w["name"])}"></div>'
                     f'<div class="p" style="grid-column:{c};grid-row:{g+2}">{esc(w["producer"])}</div>'
                     f'<div class="n" style="grid-column:{c};grid-row:{g+3}">{esc(w["name"])}</div>'
                     f'<div class="v" style="grid-column:{c};grid-row:{g+4}">{esc(w["vintage"])}</div>')
    # Each bottle row takes four grid rows (bottle, producer, name, vintage)
    # so labels line up across a row; a flexible spacer row sits between
    # bottle rows and takes up the remaining height.
    tmpl=' '.join(('1fr ' if r else '')+f'{BH}px auto auto auto' for r in range(rows))
    return f"""<div class="slide slide--light">
{mark(False)}
<div class="top"><span class="eyebrow">{esc(NAME)} · {len(T)} tastings · {len(ALL)} wines</span></div>
<div class="grid" style="grid-template-rows:{tmpl}">{''.join(items)}</div>
</div>"""

# ---------------------------------------------------------------- slides
def fn(pos,key): return f'slide-{pos:02d}-{key}'
SLIDES=[(fn(POS['cover'],'cover'),f'{NAME}, cover',COVER_CSS,COVER),
        *([(fn(POS['river'],'river'),f'{NAME}, the river',RIVER_CSS,river())] if 'river' in POS else []),
        (fn(POS['group0'],GROUPS[0][0]),f'{NAME}, {GROUPS[0][1]}',LIST_CSS,group_list(GROUPS[0][1],GROUPS[0][2])),
        (fn(POS['group1'],GROUPS[1][0]),f'{NAME}, {GROUPS[1][1]}',LIST_CSS,group_list(GROUPS[1][1],GROUPS[1][2])),
        (fn(POS['closing'],'closing'),f'{NAME}, closing',CLOSE_CSS,CLOSE),
        (fn(POS['map'],'map-west'),f'{NAME}, map, west',MAP_CSS,map_slide(0)),
        (fn(POS['map']+1,'map-east'),f'{NAME}, map, east',MAP_CSS,map_slide(1)),
        (fn(POS['bottles'],'all-bottles'),f'{NAME}, all bottles',BOTTLE_CSS,bottles())]

if __name__=='__main__':
    names=[]
    for name,title,css,body in sorted(SLIDES):   # carousel order
        open(os.path.join(HERE,name+'.html'),'w',encoding='utf-8').write(page(title,css,body,COLOUR))
        names.append(name); print('wrote',name)
    # render.js reads this list, so the two never disagree on file names
    open(os.path.join(HERE,'slides.json'),'w').write(__import__('json').dumps(names,indent=1)+'\n')
