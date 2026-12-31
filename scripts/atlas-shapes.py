#!/usr/bin/env python3
"""Draws the appellations of one region of the Atlas from public data.

  python3 -m venv /tmp/atlas && /tmp/atlas/bin/pip install -r scripts/atlas-requirements.txt
  /tmp/atlas/bin/python scripts/atlas-shapes.py --check Bordeaux    compare with what is published
  /tmp/atlas/bin/python scripts/atlas-shapes.py Bordeaux            write the files
  node scripts/atlas-cards.js                                       then the home page cards

To add an appellation: add its INAO name to REGIONS below, run --check (only
the new one should be reported), run it again without --check, take the name
out of `undrawn` in _data/atlas.yml, and look at the region on the Atlas.

Writes, for that region only: assets/atlas/<region>.json, its entries in
base.json and outlines.json, and its images in relief/. While the region keeps
its extent, its water and grey outline stay as published. When it grows, the
water is drawn again, and the grey outline too if the region has `wines` below.
Outlines of the whole map (`d` in outlines.json) are never touched.

--check on 31 December 2026 found every region the same as published, but for
one crumb of land in Givry (Burgundy) that this script leaves out.

Sources: INAO plots, communes (ADMIN EXPRESS) and water (BD CARTO) through
IGN's service data.geopf.fr; relief from Terrain Tiles. See the README.
Downloads are kept in --cache, so a second run is quick; delete that folder to
fetch newer data.
"""
import argparse, json, math, os, pickle, re, sys, tempfile, threading, unicodedata
import urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

import cv2
import numpy as np
import shapely
from pyproj import Transformer
from shapely import transform
from shapely.geometry import MultiPolygon, Polygon, box, shape
from shapely.ops import unary_union

ATLAS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'atlas')

# areas: the names INAO uses. wines: the name every plot of the region carries,
# for its grey outline. rivers: lon and lat box for the rivers, when the
# default (the region and some room around it) does not suit.
REGIONS = {
    'Bordeaux': {'areas': ['Sauternes', 'Margaux'], 'wines': 'Bordeaux', 'rivers': (-1.25, .2, 44.35, 45.5)},
    'Beaujolais': {'areas': ['Beaujolais', 'Morgon', 'Fleurie']},
    'Languedoc-Roussillon': {'areas': ['Côtes du Roussillon Villages', 'Terrasses du Larzac']},
    'Alsace': {'areas': ['Alsace']},
    'Loire': {'areas': ['Muscadet Sèvre et Maine', 'Savennières', 'Savennières Roche aux Moines', 'Coulée de Serrant',
                        'Bonnezeaux', 'Saumur', 'Saumur-Champigny', 'Vouvray', 'Montlouis-sur-Loire', 'Chinon', 'Bourgueil',
                        'Saint-Nicolas-de-Bourgueil', 'Pouilly-Fumé ou Blanc Fumé de Pouilly', 'Sancerre']},
    'Jura': {'areas': ['Côtes du Jura', 'Arbois', "L'Etoile", 'Château-Chalon']},
    'Northern Rhône': {'areas': ['Saint-Joseph', 'Saint-Péray', 'Cornas', 'Côte Rôtie', 'Condrieu',
                                 "Hermitage ou Ermitage ou l'Hermitage ou l'Ermitage"]},
    'Southern Rhône': {'areas': ['Châteauneuf-du-Pape', 'Gigondas', 'Lirac', 'Tavel']},
    'Burgundy': {'areas': ['Meursault', 'Montagny', 'Beaune premier cru', 'Chassagne-Montrachet premier cru',
                           'Givry premier cru', 'Saint-Romain']},
}
# INAO name: the name on the site, where they differ
NAME = {
    "Hermitage ou Ermitage ou l'Hermitage ou l'Ermitage": 'Hermitage',
    'Pouilly-Fumé ou Blanc Fumé de Pouilly': 'Pouilly-Fumé', "L'Etoile": "L'Étoile", 'Côte Rôtie': 'Côte-Rôtie',
    'Givry premier cru': 'Givry 1er Cru', 'Beaune premier cru': 'Beaune 1er Cru',
    'Chassagne-Montrachet premier cru': 'Chassagne-Montrachet 1er Cru',
    'Muscadet Sèvre et Maine': 'Muscadet Sèvre-et-Maine',
    'Savennières Roche aux Moines': 'Savennières-Roche-aux-Moines',
    'Coulée de Serrant': 'Savennières-Coulée-de-Serrant',
}

PLOTS, COMMUNES, WATER = 'AOC-VITICOLES:aire_parcellaire', 'ADMINEXPRESS-COG-CARTO.LATEST:commune', 'BDCARTO_V5:surface_hydrographique'
TO_DEG = Transformer.from_crs(2154, 4326, always_xy=True).transform
TO_M = Transformer.from_crs(4326, 2154, always_xy=True).transform
CACHE = None


# ── Data ──────────────────────────────────────────────────

def get(layer, where, count=5000, start=0):
    q = dict(SERVICE='WFS', VERSION='2.0.0', REQUEST='GetFeature', OUTPUTFORMAT='application/json',
             TYPENAMES=layer, COUNT=count, STARTINDEX=start, CQL_FILTER=where)
    for attempt in range(3):
        try:
            with urllib.request.urlopen('https://data.geopf.fr/wfs/ows?' + urllib.parse.urlencode(q), timeout=60) as r:
                return json.load(r)['features']
        except Exception as e:
            err = e
    sys.exit(f'data.geopf.fr did not answer for {where}: {err}')   # never draw from part of the data


def pages(layer, where, count):
    out, start = [], 0
    while True:
        page = get(layer, where, count, start)
        out += page
        if len(page) < count:
            return out
        start += count


def cached(name, make):
    p = os.path.join(CACHE, re.sub(r'\W', '_', name) + '.pkl')
    if not os.path.exists(p):
        value = make()
        with open(p + '.part', 'wb') as f:
            pickle.dump(value, f)
        os.replace(p + '.part', p)
    with open(p, 'rb') as f:
        return pickle.load(f)


def like(name):
    return "denom ILIKE '%" + re.sub(r'[^\w]', '_', name) + "%'"


def plots(name):
    """Every plot of one appellation, joined."""
    def make():
        g = [shape(f['geometry']) for f in pages(PLOTS, like(name), 5000) if name in f['properties']['denom'].split(',')]
        if not g:
            sys.exit(f'INAO has no plots named "{name}"')
        return unary_union([(x if x.is_valid else x.buffer(0)).buffer(1) for x in g])
    return cached('plots ' + name, make)


def around(layer, field, name):
    def make():
        x0, y0, x1, y1 = plots(name).bounds
        m = 2500
        where = f"BBOX({field},{x0-m:.0f},{y0-m:.0f},{x1+m:.0f},{y1+m:.0f},'EPSG:2154')"
        return [(f['properties'], metres(shape(f['geometry']))) for f in pages(layer, where, 3000) if f['geometry']]
    return cached(f'{layer} {name}', make)


# ── Shapes ────────────────────────────────────────────────

def metres(g):
    return g if g.bounds[0] > 1000 else transform(g, lambda p: np.column_stack(TO_M(p[:, 0], p[:, 1])))


def polys(g):
    return [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and not p.is_empty]


def valid(g):
    return g if g.is_valid else g.buffer(0)


def path(g):
    """SVG path: x = lon * 68.8, y = -lat * 100, both * 1000, relative after the first point."""
    out = []
    for p in polys(g):
        for ring in (p.exterior, *p.interiors):
            c = np.array(ring.coords)[:, :2]
            lon, lat = TO_DEG(c[:, 0], c[:, 1])
            c = np.column_stack([np.round(np.array(lon) * 68.8 * 1000), np.round(-np.array(lat) * 100 * 1000)]).astype(int)
            x, y = px, py = c[0]
            steps = []
            for x2, y2 in c[1:-1]:
                if (x2, y2) != (px, py):
                    steps.append(f'{x2-px} {y2-py}')
                    px, py = x2, y2
            if len(steps) > 1:
                out.append(f'M{x} {y}l' + ' '.join(steps).replace(' -', '-') + 'z')
    return ''.join(out)


def solid(g, keep, holes=None):
    """Polygons over `keep` m2, with holes over `holes` m2 (none when None)."""
    return MultiPolygon([Polygon(p.exterior, [h for h in p.interiors if holes is not None and Polygon(h).area > holes])
                         for p in polys(g) if p.area > keep])


def clean(g, tol, smallest):
    return solid(valid(g.buffer(tol).buffer(-tol).simplify(tol)), smallest, smallest)


def bbox(g):
    x0, y0, x1, y1 = g.bounds
    lon, lat = TO_DEG([x0, x0, x1, x1], [y0, y1, y0, y1])
    return [round(v, 4) for v in (min(lon), max(lon), min(lat), max(lat))]


def appellation(name):
    g = plots(name)
    ha = g.area / 1e4
    # the larger the area, the coarser the line
    tol, smallest = (5, 300) if ha < 600 else (11, 2500) if ha < 4500 else (20, 7000) if ha < 13000 else (34, 20000)
    g = g.simplify(tol / 3)
    line = clean(g, tol, smallest)
    body = line.buffer(0)
    shapely.prepare(body)
    shares, communes = [], {}
    for p, c in around(COMMUNES, 'geometrie', name):
        if not body.intersects(c):
            continue
        c = valid(c)
        share = c.intersection(body).area / 1e4
        if share > max(1, .004 * ha):       # a commune counts from 1 ha and 0.4% of the area
            shares.append((round(share, 1), p['code_insee']))
            communes[p['code_insee']] = (p['nom_officiel'], c)
    shares.sort(reverse=True)
    return {'ha': round(ha), 'd': path(line), 'b': bbox(g), 'v': [i for _, i in shares]}, communes


def villages(communes):
    ids = list(communes)
    out = {}
    for i, g in zip(ids, shapely.coverage_simplify([communes[i][1] for i in ids], 28)):
        name, full = communes[i]
        c = full.centroid if full.contains(full.centroid) else full.representative_point()
        lon, lat = TO_DEG(c.x, c.y)
        g = max(polys(g), key=lambda p: p.area)
        out[i] = {'n': name, 'd': path(g), 'p': [round(lon, 4), round(lat, 4)], 'b': bbox(g)}
    return out


def soft(names, joined=True):
    g = [plots(n).simplify(60).buffer(260) for n in names]
    return (unary_union(g) if joined else g[0]).buffer(-200).simplify(190)


def light(name):
    """The appellation on the wide map."""
    g = soft([name], joined=False)
    big = solid(g, 2e5, 2e5)
    return path(big if polys(big) else g)


def water(names, b, rivers):
    near = {p['cleabs']: g for n in names for p, g in around(WATER, 'geometrie', n) if g.area > 4e4}
    x0, x1, y0, y1 = rivers or (b[0] - .5, b[1] + .5, b[2] - .3, b[3] + .3)
    def tile(a):
        i, j = a
        w, h = (x1 - x0) / 5, (y1 - y0) / 4
        where = f"BBOX(geometrie,{x0+w*i},{y0+h*j},{x0+w*(i+1)},{y0+h*(j+1)},'EPSG:4326')"
        return [metres(shape(f['geometry'])) for f in pages(WATER, where, 5000) if f['geometry']]
    def make():
        with ThreadPoolExecutor(8) as e:
            return [g for t in e.map(tile, [(i, j) for i in range(5) for j in range(4)]) for g in t if g.area > 1.5e5]
    wide = cached(f'rivers {x0} {x1} {y0} {y1}', make)
    return (path(clean(unary_union(list(near.values())), 14, 3e4))
            + path(clean(unary_union([g.buffer(0) for g in wide]), 22, 1.2e5)))


def outline(names, wines, b):
    """The grey outline of the open region: every plot of the region, plots under 2.4 km apart joined;
    finer around its appellations than further out."""
    def make():
        first = get(PLOTS, like(wines), 1000)
        rest, start = [], 1000
        while len(first) == 1000:
            with ThreadPoolExecutor(6) as e:
                got = list(e.map(lambda s: get(PLOTS, like(wines), 1000, s), range(start, start + 6000, 1000)))
            rest += [f for page in got for f in page]
            start += 6000
            if len(got[-1]) < 1000:
                break
        ours = lambda f: any(re.match(re.escape(wines) + r'($|[ -])', d.strip()) for d in f['properties']['denom'].split(','))
        return [shape(f['geometry']).wkb for f in first + rest if ours(f)]
    g = shapely.buffer(shapely.simplify(shapely.from_wkb(cached('region ' + wines, make)), 30), 1200, quad_segs=5)
    g = unary_union(list(g)).buffer(-950, quad_segs=5)
    g = solid(unary_union([g, *[plots(n).simplify(20).buffer(200) for n in names]]), 0, 6e6)
    g = g.difference(box(9e5, 6.2e6, 9.5e5, 6.3e6))     # takes nothing off; sets where each ring starts, as in the first run
    g = MultiPolygon([p for p in polys(g) if p.area > 3e5])
    coarse = MultiPolygon([p for p in polys(valid(g.simplify(420))) if p.area > 5e5])
    x, y = TO_M([b[0], b[1], b[0], b[1]], [b[2], b[3], b[3], b[2]])
    w = max(max(x) - min(x), max(y) - min(y))
    near = box(min(x) - w, min(y) - w, max(x) + w, max(y) + w)
    fine = valid(g.intersection(near).simplify(max(40, w / 900)))
    return path(MultiPolygon(polys(fine) + [p for p in polys(coarse.difference(near)) if p.area > 3e5]))


# ── Relief ────────────────────────────────────────────────

def tile(z, x, y):
    p = os.path.join(CACHE, f'{z}_{x}_{y}.png')
    if not os.path.exists(p):
        for attempt in range(3):
            try:
                with urllib.request.urlopen(f'https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png', timeout=20) as r:
                    data = r.read()
                part = f'{p}.{threading.get_ident()}'
                with open(part, 'wb') as f:
                    f.write(data)
                os.replace(part, p)
                break
            except Exception as e:
                err = e
        else:
            sys.exit(f'relief tile {z}/{x}/{y}: {err}')
    i = cv2.imread(p)[:, :, ::-1].astype(float)
    return i[:, :, 0] * 256 + i[:, :, 1] + i[:, :, 2] / 256 - 32768


def relief(b, whole):
    """Hill shading around a box, fading out at the edges. Returns its box and the webp bytes."""
    a, b, c, d = b
    f = .3 if whole else .55
    w, h = (b - a) * .688, d - c
    m = max(w, h, .05)
    cx, cy = (a + b) / 2, (c + d) / 2
    w, h = max(w, m * .75) + m * f * 2 * .7, max(h, m * .6) + m * f * 2 * .6
    a, b, c, d = cx - w / .688 / 2, cx + w / .688 / 2, cy - h / 2, cy + h / 2
    W = 1300 if whole else 1000
    H = int(W * h / w)
    if H > 1300:
        W, H = int(W * 1300 / H), 1300
    z = min(13, max(7, round(math.log2(360 / (b - a) * W / 256))))
    n = 2 ** z
    X = lambda lon: (lon + 180) / 360 * n * 256
    Y = lambda lat: (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n * 256
    x0, x1, y0, y1 = int(X(a) // 256), int(X(b) // 256), int(Y(d) // 256), int(Y(c) // 256)
    with ThreadPoolExecutor(8) as e:
        t = list(e.map(lambda q: tile(z, *q), [(x, y) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)]))
    nx = x1 - x0 + 1
    E = np.vstack([np.hstack(t[r * nx:r * nx + nx]) for r in range(y1 - y0 + 1)])
    mx, my = np.meshgrid(X(np.linspace(a, b, W)) - x0 * 256, Y(np.linspace(d, c, H)) - y0 * 256)
    e = cv2.remap(E.astype(np.float32), mx.astype(np.float32), my.astype(np.float32), cv2.INTER_CUBIC)
    e = cv2.GaussianBlur(e, (0, 0), 1.6)
    gy, gx = np.gradient(e, (d - c) * 111320 / H)
    s = .42 / (np.percentile(np.hypot(gx, gy), 96) + .03)       # flat country gets more contrast
    gx *= s
    gy *= s
    L = np.array([-.55, -.55, .63])
    L /= np.linalg.norm(L)
    shade = (-gx * L[0] - gy * L[1] + L[2]) / np.sqrt(1 + gx ** 2 + gy ** 2)
    T = np.clip((shade - L[2]) * 1.5, -1, 1)[..., None]
    base, dark, pale = (np.array(v, float) for v in ([0xEC, 0xE8, 0xDF], [0x9A, 0x90, 0x84], [0xFD, 0xFC, 0xF8]))
    im = np.where(T < 0, base + (dark - base) * -T, base + (pale - base) * T)
    edge = lambda k: np.clip(np.minimum(np.arange(k), np.arange(k)[::-1]) / (k * .13), 0, 1)
    ease = lambda v: v * v * (3 - 2 * v)
    alpha = np.outer(ease(edge(H)), ease(edge(W))) * 255
    data = cv2.imencode('.webp', np.dstack([im[:, :, ::-1], alpha]).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 56])[1]
    return [float(v) for v in (a, b, c, d)], data.tobytes()


# ── One region ────────────────────────────────────────────

def slug(s):
    return re.sub(r'[^a-z0-9]+', '-', unicodedata.normalize('NFD', s).encode('ascii', 'ignore').decode().lower()).strip('-')


def draw(region, base, outlines, old):
    cfg = REGIONS[region]
    names = cfg['areas']
    with ThreadPoolExecutor(6) as e:
        list(e.map(plots, names))
        got = dict(zip(names, e.map(appellation, names)))
    names = sorted(names, key=lambda n: -got[n][0]['ha'])
    bs = [got[n][0]['b'] for n in names]
    b = [min(x[0] for x in bs), max(x[1] for x in bs), min(x[2] for x in bs), max(x[3] for x in bs)]
    communes = {i: c for n in names for i, c in got[n][1].items()}
    vill = villages(communes)
    grown = b != base['regions'].get(region, {}).get('b')

    images = {}
    file = {'relief': {}, 'areas': {}, 'villages': {}, 'plots': old.get('plots', {})}
    file['relief'][''], images[f'{slug(region)}.webp'] = relief(b, True)
    entries = []
    for n in names:
        a, key = got[n][0], slug(NAME.get(n, n))
        file['areas'][key] = {'d': a['d'], 'v': a['v']}
        file['relief'][key], images[f'{slug(region)}--{key}.webp'] = relief(a['b'], False)
        for i in a['v']:
            file['villages'][i] = vill[i]
        entries.append({'k': key, 'n': NAME.get(n, n), 'r': region, 'ha': a['ha'], 'b': a['b'], 'd': light(n)})
    file['water'] = water(names, b, cfg.get('rivers')) if grown or 'water' not in old else old['water']
    file['outline'] = old.get('outline', {})
    if grown and cfg.get('wines'):
        file['outline'] = {region: outline(names, cfg['wines'], b)}
    elif grown:
        print(f'{region} has grown: its water is new, its finer grey outline is still the published one. '
              'Add `wines` to REGIONS to draw that again.')

    smallest = 0 if region == 'Burgundy' else 4e5           # the Côte d'Or is made of small pieces
    base['regions'][region] = {'b': b, 'd': path(solid(soft(names), smallest))}
    at = next((i for i, a in enumerate(base['areas']) if a['r'] == region), len(base['areas']))
    rest = [a for a in base['areas'] if a['r'] != region]
    base['areas'] = rest[:at] + entries + rest[at:]
    if 'areas' in outlines.get(region, {}):
        known = outlines[region]['areas']
        known += [a['k'] for a in entries if a['k'] not in known]
    return file, images


def differences(a, b, at=''):
    if isinstance(a, dict) and isinstance(b, dict):
        return [x for k in {**a, **b} for x in differences(a.get(k), b.get(k), f'{at}/{k}')]
    return [] if a == b else [at + (' (new)' if a is None else ' (gone)' if b is None else '')]


def main():
    global CACHE
    ap = argparse.ArgumentParser(description='Draws one region of the Atlas (see the top of this file).')
    ap.add_argument('region', choices=REGIONS)
    ap.add_argument('--check', action='store_true', help='write nothing, list what would change')
    ap.add_argument('--cache', default=os.path.join(tempfile.gettempdir(), 'cellar-atlas'))
    o = ap.parse_args()
    CACHE = o.cache
    os.makedirs(CACHE, exist_ok=True)
    at = lambda *p: os.path.join(ATLAS, *p)
    def read(p):
        with open(at(p), encoding='utf-8') as f:
            return json.load(f)
    own = slug(o.region) + '.json'
    before = {p: read(p) for p in ('base.json', 'outlines.json', own) if os.path.exists(at(p))}
    after = json.loads(json.dumps(before))
    after[own], images = draw(o.region, after['base.json'], after['outlines.json'], before.get(own, {}))

    view = lambda d: {**d, 'base.json': {**d['base.json'], 'areas': {a['r'] + ' ' + a['k']: a for a in d['base.json']['areas']}}}
    changed = differences(view(before), view(after))
    for name, data in images.items():
        p = at('relief', name)
        if not os.path.exists(p):
            changed.append(f'/relief/{name} (new)')
        else:
            with open(p, 'rb') as f:
                if f.read() != data:
                    changed.append(f'/relief/{name}')
    print(f'{o.region}: ' + ('same as published' if not changed else f'{len(changed)} differences\n  ' + '\n  '.join(changed)))
    if o.check:
        return
    for p, d in after.items():
        with open(at(p), 'w', encoding='utf-8') as f:
            json.dump(d, f, ensure_ascii=False, separators=(',', ':'))
    for name, data in images.items():
        with open(at('relief', name), 'wb') as f:
            f.write(data)
    print('written; now run: node scripts/atlas-cards.js')


if __name__ == '__main__':
    main()
