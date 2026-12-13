# Builds the self-contained Christmas Night 2026 feed slides (1080x1350).
# Same pipeline as rhone-chapter/src/build.py and fiano-horizontal/src/build.py:
# fonts and bottle cutouts are embedded as base64 so nothing loads over the
# network, then render.js writes the PNGs one level up.
# Wines, producers, vintages, appellations, regions and presenters are read
# from _data/christmas_night_2026.yml, never retyped here. Everything else
# (copy, pairings, colours) sits in the constants below.
# Fonts come from the @fontsource npm packages
# (npm i @fontsource/cormorant-garamond @fontsource/dm-mono), found via
# FONTSOURCE_DIR or ./node_modules/@fontsource/.
# Slide 1 is Silvio's photo, copied unchanged as slide-1-photo.jpg: this
# script does not touch it.
import base64, os, html
import yaml
HERE=os.path.dirname(os.path.abspath(__file__))
def _repo_root(d):
    while not os.path.exists(os.path.join(d,'_config.yml')):
        if os.path.dirname(d)==d: raise SystemExit('repo root (_config.yml) not found')
        d=os.path.dirname(d)
    return d
REPO=_repo_root(HERE)
FS=os.environ.get('FONTSOURCE_DIR','node_modules/@fontsource').rstrip('/')+'/'
def b64(p): return base64.b64encode(open(p,'rb').read()).decode()
def esc(s): return html.escape(str(s),quote=True)
def face(fam,path,w,st):
    return f"@font-face{{font-family:'{fam}';src:url(data:font/woff2;base64,{b64(FS+path)}) format('woff2');font-weight:{w};font-style:{st};}}"
FONTS='\n'.join([
    face('Cormorant Garamond',f'cormorant-garamond/files/cormorant-garamond-latin-{w}-{s}.woff2',w,s)
    for w in (300,400,500) for s in ('normal','italic')]+[
    face('DM Mono',f'dm-mono/files/dm-mono-latin-{w}-normal.woff2',w,'normal') for w in (300,400)])

# ── Settings and copy ─────────────────────────────────────────────────
SHOW_PRESENTERS=True        # slide 4: set False to drop the presenter column
GUESTS='Twelve'             # deck, host sheet and tastings.yml all say 12 guests
DATE='11 December 2026'
CLARET='#4E1A24'            # slide 8; clearly redder than the Fiano plum #3B1A2E
GREEN='#2C4A3E'             # slide 9, as the Rhône closing slide
GOLD_DARK='#C2A15A'         # gold on dark grounds, warmer and lighter than #8B6914

NIGHT_EYEBROW=f'Grape Studies · One-off · {DATE}'
NIGHT_TITLE='Christmas Night'
NIGHT_LINES=[
    ('The table',   f'{GUESTS} people, nine bottles.'),
    ('The bottles', 'Each one brought and presented by a guest.'),
    ('The blind',   'Nobody knew the lineup, only their own wine, until Friday night.'),
    ('The costs',   'Bottles and food pooled, split equally.'),
    ('The food',    'One pairing per wine, nothing cooked.'),
]
# Pairings in service order, as on the host sheet after Silvio's corrections
# of 10 and 11 December (caciocavallo, no honey, pâté en croûte).
PAIRINGS=[
    'Gildas and chips',
    'Gougères and foie gras',
    'Chèvre bouchée',
    'Smoked salmon',
    'Aged Comté',
    'Pâté en croûte',
    'Jamón ibérico bellota',
    'Bread with caciocavallo',
    'Saint Agur and dried apricots',
]
XMAS_EYEBROW='Cellar · 2026'
XMAS_TITLE='Merry Christmas.'
XMAS_BODY=('Nineteen tastings and twenty-eight different people around the table this year. '
           'Thank you for turning a small project into something big and meaningful, '
           'and for laying the foundation for an even stronger year ahead.')
CLOSE_EYEBROW='Grape Studies · Christmas Night 2026'
CLOSE_TITLE='Nine bottles, one table.'
CLOSE_URL='silviodirubbo.github.io/cellar'
NEXT_DATE='2027-01-09'      # kept only while this date is in _data/tastings.yml
NEXT_LINE='Back on 9 January 2027.'
ZOOM_WINE=6                 # slide 7: the wine whose deck maps go country to vineyard
# Per-map crop focus for the tiles (CSS object-position), default centre.
MAP_FOCUS={'christmas-night-2026/map_castilla_y_leon.png':'40% 55%',
           'fiano-horizontal/map_irpinia.jpg':'35% 45%',
           'christmas-night-2026/map_sauternes_barsac.jpg':'60% 70%',
           'bourgogne-chardonnay-brunello/map_bourgogne.jpg':'85% 8%'}

# ── Data ──────────────────────────────────────────────────────────────
WINES=yaml.safe_load(open(os.path.join(REPO,'_data','christmas_night_2026.yml'),encoding='utf-8'))['wines']
assert len(WINES)==9 and len(PAIRINGS)==9
TASTINGS=yaml.safe_load(open(os.path.join(REPO,'_data','tastings.yml'),encoding='utf-8'))
HAS_NEXT=any(str(t.get('date'))==NEXT_DATE for t in TASTINGS)
COUNTRIES=list(dict.fromkeys(w['country'] for w in WINES))
NUMBERS={1:'One',2:'Two',3:'Three',4:'Four',5:'Five',6:'Six',7:'Seven',8:'Eight',9:'Nine'}
def short_app(a): return a.replace(' DOCG','').replace(' AOC','').replace(' DOC','')
def app_label(a): return short_app(a).replace('DO ','')
def presenter(w): return w['presenters'].replace(' & ',' and ')
def bottle(w): return os.path.join(HERE,'bottles',os.path.basename(w['image']).replace('bottle_',''))

# Maps are the ones each wine already shows in the deck (its maps list in
# _data/christmas_night_2026.yml), read from assets/tastings/. They are only
# flattened onto white and downsized for embedding; tiles crop them with
# object-fit, nothing is redrawn.
from io import BytesIO
from PIL import Image
def map_src(file, maxw=1100):
    im=Image.open(os.path.join(REPO,'assets','tastings',file))
    if im.mode in ('RGBA','LA','P'):
        im=im.convert('RGBA'); bg=Image.new('RGB',im.size,(255,255,255)); bg.paste(im,mask=im.split()[3]); im=bg
    else: im=im.convert('RGB')
    if im.width>maxw: im=im.resize((maxw,round(im.height*maxw/im.width)),Image.LANCZOS)
    buf=BytesIO(); im.save(buf,'JPEG',quality=90); return 'data:image/jpeg;base64,'+base64.b64encode(buf.getvalue()).decode()

BASE="""
:root{--warm-white:#FDFCFA;--off-white:#F7F5F0;--ink:#1A1814;--ink-mid:#4A4640;
--ink-light:#8A8480;--green:#2C4A3E;--gold:#8B6914;--rule:#E2DED8;
--serif:'Cormorant Garamond',Georgia,serif;--mono:'DM Mono',ui-monospace,monospace;}
*{margin:0;padding:0;box-sizing:border-box;}
html,body{width:1080px;height:1350px;overflow:hidden;}
.slide{position:relative;width:1080px;height:1350px;overflow:hidden;font-family:var(--serif);
  -webkit-font-smoothing:antialiased;font-variant-numeric:lining-nums;}
.mark{position:absolute;top:76px;left:76px;display:flex;align-items:center;gap:14px;}
.mark svg{display:block;}
.mark span{font-family:var(--serif);font-style:italic;font-weight:400;font-size:28px;line-height:1;}
.eyebrow{font-family:var(--mono);font-weight:400;font-size:15px;letter-spacing:.2em;text-transform:uppercase;}
.slide--light{background:var(--off-white);color:var(--ink);}
.slide--light .eyebrow{color:var(--ink-light);}
.slide--dark{color:var(--warm-white);}
.slide--dark .eyebrow{color:rgba(253,252,250,.55);}
"""

def mark(dark):
    # As rhone-chapter: three r13 circles, the middle one filled. On dark
    # grounds the middle circle takes warm white so it does not vanish.
    if dark:
        stroke,mid,text='rgba(253,252,250,.45)','rgba(253,252,250,.55)','#FDFCFA'
    else:
        stroke,mid,text='#1A1814','#2C4A3E','#1A1814'
    return f"""<div class="mark">
  <svg width="48" height="16" viewBox="0 0 96 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <circle cx="16" cy="16" r="13" stroke="{stroke}" stroke-width="1.4"/>
    <circle cx="48" cy="16" r="13" fill="{mid}"/>
    <circle cx="80" cy="16" r="13" stroke="{stroke}" stroke-width="1.4"/>
  </svg>
  <span style="color:{text}">Cellar.</span>
</div>"""

def page(title, css, body):
    return f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>{esc(title)}</title>
<style>
{FONTS}
{BASE}
{css}
</style></head><body>
{body}
</body></html>
"""

# Shared head for the light information slides: eyebrow with a short rule,
# then a light Cormorant headline (as the Fiano bottle slide).
HEAD_CSS="""
.head{position:absolute;top:168px;left:76px;right:76px;}
.head .eyebrow{display:flex;align-items:center;gap:22px;}
.head .eyebrow::after{content:'';width:88px;height:1px;background:var(--rule);}
.head h1{font-weight:300;font-size:84px;line-height:1;letter-spacing:-.01em;margin-top:30px;}
.head h1 em{font-style:italic;color:var(--green);}
"""
def head(eyebrow, title):
    return f'<div class="head"><div class="eyebrow">{esc(eyebrow)}</div><h1>{title}</h1></div>'

# ── SLIDE 2: how the night works ──────────────────────────────────────
S2_CSS=HEAD_CSS+"""
.lines{position:absolute;left:76px;right:76px;top:470px;list-style:none;border-top:1px solid var(--rule);}
.lines li{display:grid;grid-template-columns:210px 1fr;column-gap:24px;align-items:baseline;
  padding:46px 0;border-bottom:1px solid var(--rule);}
.lines .eyebrow{font-size:15px;}
.lines p{font-weight:400;font-size:36px;line-height:1.2;color:var(--ink);}
"""
S2=f"""<div class="slide slide--light">
{mark(False)}
{head(NIGHT_EYEBROW, esc(NIGHT_TITLE))}
<ul class="lines">{''.join(f'<li><span class="eyebrow">{esc(k)}</span><p>{esc(v)}</p></li>' for k,v in NIGHT_LINES)}</ul>
</div>"""

# ── SLIDE 3: all nine bottles, 5 + 4, equal height ────────────────────
# Grid and labels as rhone-chapter slide 4, shelf shadow as the Fiano post.
S3_CSS="""
.top{position:absolute;top:76px;right:76px;height:16px;display:flex;align-items:center;}
.top .eyebrow{font-size:13px;}
.rows{position:absolute;left:76px;right:76px;top:150px;bottom:76px;display:flex;flex-direction:column;
  justify-content:center;gap:64px;}
.row{display:flex;justify-content:center;align-items:stretch;}
.cell{flex:0 0 185.6px;display:flex;flex-direction:column;align-items:center;text-align:center;padding:0 6px;}
.cell .b{height:360px;width:100%;display:flex;align-items:flex-end;justify-content:center;
  border-bottom:1px solid var(--rule);}
.cell img{display:block;height:346px;width:auto;filter:drop-shadow(0 6px 10px rgba(26,24,20,.10));}
.cell .p{font-family:var(--mono);font-size:13px;letter-spacing:.08em;line-height:1.3;text-transform:uppercase;
  color:var(--ink-light);margin-top:14px;min-height:34px;}
.cell .n{font-weight:400;font-size:23px;line-height:1.08;margin-top:6px;}
.cell .v{font-family:var(--mono);font-size:13px;letter-spacing:.08em;color:var(--ink-light);margin-top:auto;padding-top:8px;}
"""
def cell(w):
    return (f'<div class="cell"><div class="b"><img src="data:image/png;base64,{b64(bottle(w))}" '
            f'alt="{esc(w["producer"])}, {esc(w["name"])} {esc(w["vintage"])}"></div>'
            f'<div class="p">{esc(w["producer"])}</div><div class="n">{esc(w["name"])}</div>'
            f'<div class="v">{esc(w["vintage"])}</div></div>')
S3=f"""<div class="slide slide--light">
{mark(False)}
<div class="top"><span class="eyebrow">{len(WINES)} wines · {len(COUNTRIES)} countries</span></div>
<div class="rows">
  <div class="row">{''.join(cell(w) for w in WINES[:5])}</div>
  <div class="row">{''.join(cell(w) for w in WINES[5:])}</div>
</div>
</div>"""

# ── SLIDE 4: in order of service ──────────────────────────────────────
LIST_CSS=HEAD_CSS+"""
.list{position:absolute;left:76px;right:76px;top:380px;list-style:none;border-top:1px solid var(--rule);}
.list li{display:grid;align-items:baseline;column-gap:22px;padding:var(--pad,17px) 0 calc(var(--pad,17px) - 1px);border-bottom:1px solid var(--rule);}
.list .no{font-family:var(--mono);font-size:15px;letter-spacing:.1em;color:var(--ink-light);}
.list .w{font-weight:400;font-size:30px;line-height:1.1;color:var(--ink);}
.list .w .y{font-family:var(--mono);font-size:15px;letter-spacing:.1em;color:var(--ink-light);margin-left:10px;}
.list .a{display:block;font-family:var(--mono);font-size:13px;letter-spacing:.12em;text-transform:uppercase;
  color:var(--ink-light);margin-top:6px;}
.list .r{font-family:var(--mono);font-size:14px;letter-spacing:.14em;text-transform:uppercase;color:var(--ink-mid);
  text-align:right;}
.list .f{font-style:italic;font-weight:400;font-size:28px;line-height:1.15;color:var(--ink-mid);text-align:right;}
"""
S4_COLS='44px 1fr 220px' if SHOW_PRESENTERS else '44px 1fr'
def row4(i,w):
    who=f'<span class="r">{esc(presenter(w))}</span>' if SHOW_PRESENTERS else ''
    return (f'<li style="grid-template-columns:{S4_COLS}"><span class="no">{i:02d}</span>'
            f'<span class="w">{esc(w["name"])}<span class="y">{esc(w["vintage"])}</span>'
            f'<span class="a">{esc(app_label(w["appellation"]))}</span></span>{who}</li>')
S4=f"""<div class="slide slide--light">
{mark(False)}
{head(f'Christmas Night · {DATE}', 'In order of service')}
<ul class="list" style="--pad:23px">{''.join(row4(i,w) for i,w in enumerate(WINES,1))}</ul>
</div>"""

# ── SLIDE 5: the pairings ─────────────────────────────────────────────
def row5(i,w,p):
    return (f'<li style="grid-template-columns:44px 1.3fr 1fr"><span class="no">{i:02d}</span>'
            f'<span class="w">{esc(w["name"])}</span><span class="f">{esc(p)}</span></li>')
S5=f"""<div class="slide slide--light">
{mark(False)}
{head('Christmas Night · One pairing per wine', 'Nine wines, nine <em>plates</em>.')}
<ul class="list" style="--pad:27px">{''.join(row5(i,w,p) for i,(w,p) in enumerate(zip(WINES,PAIRINGS),1))}</ul>
</div>"""

# ── SLIDE 6: every wine on its closest deck map ────────────────────────
TILE_CSS="""
.tile figure{margin:0;}
.tile .m{position:relative;overflow:hidden;border:1px solid var(--rule);background:#fff;}
.tile .m img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;}
.tile figcaption{display:flex;gap:12px;align-items:baseline;margin-top:12px;}
.tile .no{font-family:var(--mono);font-size:13px;letter-spacing:.1em;color:var(--ink-light);flex:none;}
.tile .t{font-family:var(--mono);font-size:13px;letter-spacing:.1em;text-transform:uppercase;color:var(--ink-mid);line-height:1.35;}
"""
S6_CSS=HEAD_CSS+TILE_CSS+"""
.grid{position:absolute;left:76px;right:76px;top:372px;display:grid;grid-template-columns:repeat(3,1fr);
  column-gap:26px;row-gap:30px;}
.grid .m{height:240px;}
.grid figcaption{min-height:36px;}
"""
def tile(no, m):
    pos=MAP_FOCUS.get(m['file'],'50% 50%')
    return (f'<figure class="tile"><div class="m"><img src="{map_src(m["file"])}" alt="Map: {esc(m["tag"])}" '
            f'style="object-position:{pos}"></div><figcaption><span class="no">{no}</span>'
            f'<span class="t">{esc(m["tag"])}</span></figcaption></figure>')
regions=list(dict.fromkeys((w['country'],w['region']) for w in WINES))
S6=f"""<div class="slide slide--light">
{mark(False)}
{head(f'Christmas Night · {NUMBERS[len(COUNTRIES)]} countries, {NUMBERS[len(regions)].lower()} regions', 'Every wine, on the <em>map</em>.')}
<div class="grid">{''.join(f'<div>{tile(f"{i:02d}", w["maps"][-1])}</div>' for i,w in enumerate(WINES,1))}</div>
</div>"""

# ── SLIDE 7: one wine's deck maps, broad to close ─────────────────────
ZW=WINES[ZOOM_WINE-1]
S7Z_CSS=HEAD_CSS+TILE_CSS+"""
.zoom{position:absolute;left:76px;right:76px;top:372px;display:grid;grid-template-columns:1fr 1fr;
  column-gap:28px;row-gap:34px;}
.zoom .m{height:330px;}
.note{position:absolute;left:76px;right:76px;bottom:76px;border-top:1px solid var(--rule);padding-top:24px;}
.note .eyebrow{font-size:13px;color:var(--ink-light);}
.note p{font-style:italic;font-weight:400;font-size:30px;line-height:1.25;color:var(--ink-mid);margin-top:10px;}
"""
S7Z=f"""<div class="slide slide--light">
{mark(False)}
{head(f'Christmas Night · Wine {ZOOM_WINE:02d} in the deck', 'From country to <em>clos</em>.')}
<div class="zoom">{''.join(f'<div>{tile(f"{k}/{len(ZW["maps"])}", m)}</div>' for k,m in enumerate(ZW['maps'],1))}</div>
<div class="note"><div class="eyebrow">{esc(ZW['name'])} · {esc(ZW['vintage'])}</div>
<p>In the deck, every wine starts on its country map and zooms in from there.</p></div>
</div>"""

# ── SLIDES 8 and 9: dark closing slides (layout of rhone-chapter slide 5) ─
DARK_CSS=f"""
.body{{position:absolute;left:76px;right:76px;top:50%;transform:translateY(-46%);}}
.body h2{{font-weight:300;font-style:italic;font-size:76px;line-height:1.12;letter-spacing:-.005em;
  margin-top:40px;max-width:880px;}}
.body .rule{{width:88px;height:1px;background:rgba(253,252,250,.28);margin:56px 0 40px;}}
.body .rule--gold{{background:{GOLD_DARK};}}
.body p{{font-weight:300;font-size:36px;line-height:1.38;max-width:860px;color:rgba(253,252,250,.86);}}
.body a{{font-family:var(--mono);font-weight:400;font-size:18px;letter-spacing:.14em;text-transform:uppercase;
  color:var(--warm-white);text-decoration:underline;text-decoration-thickness:1px;
  text-underline-offset:10px;text-decoration-color:rgba(253,252,250,.6);}}
.body .next{{font-family:var(--mono);font-weight:400;font-size:15px;letter-spacing:.2em;text-transform:uppercase;
  color:{GOLD_DARK};margin-top:34px;}}
"""
S7=f"""<div class="slide slide--dark" style="background:{CLARET}">
{mark(True)}
<div class="body">
  <div class="eyebrow">{esc(XMAS_EYEBROW)}</div>
  <h2 style="font-size:104px;">{esc(XMAS_TITLE)}</h2>
  <div class="rule rule--gold"></div>
  <p>{esc(XMAS_BODY)}</p>
</div>
</div>"""
S8=f"""<div class="slide slide--dark" style="background:{GREEN}">
{mark(True)}
<div class="body">
  <div class="eyebrow">{esc(CLOSE_EYEBROW)}</div>
  <h2>{esc(CLOSE_TITLE)}</h2>
  <div class="rule"></div>
  <a>{esc(CLOSE_URL)}</a>
  {f'<div class="next">{esc(NEXT_LINE)}</div>' if HAS_NEXT else ''}
</div>
</div>"""

SLIDES=[('slide-2-night','Christmas Night, how the night works',S2_CSS,S2),
        ('slide-3-all-bottles','Christmas Night, all bottles',S3_CSS,S3),
        ('slide-4-order','Christmas Night, order of service',LIST_CSS,S4),
        ('slide-5-pairings','Christmas Night, pairings',LIST_CSS,S5),
        ('slide-6-maps','Christmas Night, every wine on the map',S6_CSS,S6),
        ('slide-7-zoom','Christmas Night, from country to clos',S7Z_CSS,S7Z),
        ('slide-8-merry-christmas','Christmas Night, merry christmas',DARK_CSS,S7),
        ('slide-9-closing','Christmas Night, closing',DARK_CSS,S8)]
if __name__=='__main__':
    for name,title,css,body in SLIDES:
        doc=page(title,css,body)
        assert '\u2014' not in doc, name
        open(os.path.join(HERE,name+'.html'),'w',encoding='utf-8').write(doc)
        print('wrote',name)
    print('next line', 'kept' if HAS_NEXT else 'dropped: date not in tastings.yml')
