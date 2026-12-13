# Chapter data for the feed carousel, read from _data/tastings.yml and
# _chapters/<slug>.md. Titles, dates, producers, names, vintages, regions and
# bottle image paths all come from the data; nothing is retyped here.
# Generalised from rhone-chapter/src/wines.py: the Loire wines already carry
# their bottle path in the `image` field, so no hand-kept image table is needed.
import os, yaml
HERE=os.path.dirname(os.path.abspath(__file__))
def _repo_root(d):
    # Walk up to the folder holding _config.yml, so the script keeps working
    # wherever the post folder sits in the repo.
    while not os.path.exists(os.path.join(d,'_config.yml')):
        if os.path.dirname(d)==d: raise SystemExit('repo root (_config.yml) not found')
        d=os.path.dirname(d)
    return d
REPO=_repo_root(HERE)

def chapter(slug):
    """Front matter of _chapters/<slug>.md (title, numeral, color, ...)."""
    txt=open(os.path.join(REPO,'_chapters',slug+'.md'),encoding='utf-8').read()
    return yaml.safe_load(txt.split('---')[1])

def load(slug, order):
    """Tastings of one chapter in the order given by `order` (a list of
    tasting slugs), each wine joined to the absolute path of its bottle image.
    Raises if `order` does not list exactly the chapter's tastings, or if any
    bottle image is missing, so the slides cannot drift from the data."""
    data=yaml.safe_load(open(os.path.join(REPO,'_data','tastings.yml'),encoding='utf-8'))
    ts={t['slug']:t for t in data if t.get('chapter')==slug}
    if set(ts)!=set(order):
        raise SystemExit(f'order {sorted(order)} does not match chapter tastings {sorted(ts)}')
    out=[]; missing=[]
    for s in order:
        t=ts[s]; wines=[]
        for w in t['wines']:
            p=os.path.join(REPO,'assets','tastings',w['image'])
            if not os.path.exists(p): missing.append(f"{s}: {w['producer']} {w['name']} -> {w['image']}")
            wines.append(dict(w,path=p))
        out.append(dict(t,wines=wines))
    if missing: raise SystemExit('missing bottle images:\n  '+'\n  '.join(missing))
    return out

if __name__=='__main__':
    import chapter as build
    print(chapter(build.CHAPTER['slug']))
    for t in load(build.CHAPTER['slug'],build.ORDER):
        print(t['chapter_order'],t['date'],t['title'],'|',t['region'],'|',len(t['wines']),'wines')
        for w in t['wines']: print('   ',w['producer'],'|',w['name'],w['vintage'],'->',os.path.relpath(w['path'],REPO))
