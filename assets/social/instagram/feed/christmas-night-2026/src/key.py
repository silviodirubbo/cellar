# Bottle cutouts for the Christmas Night 2026 bottle grid. Copied from
# assets/social/instagram/feed/rhone-chapter/src/key.py (itself adapted from
# the Fiano post):
#  - images that already carry transparency are only cropped to the bottle;
#  - opaque images are keyed against their own backdrop colour (sampled from
#    the border), with a soft 2px alpha band and colour un-premultiplied
#    against the backdrop to remove the halo.
# Bottles are read from _data/christmas_night_2026.yml, in service order.
# The report also counts light, near-opaque pixels on the outline, which is
# where a white fringe would show.
import os, sys, numpy as np
from PIL import Image
from scipy import ndimage as ndi
HERE=os.path.dirname(os.path.abspath(__file__))
def _repo_root(d):
    while not os.path.exists(os.path.join(d,'_config.yml')):
        if os.path.dirname(d)==d: raise SystemExit('repo root (_config.yml) not found')
        d=os.path.dirname(d)
    return d
REPO=_repo_root(HERE)

def crop_to_alpha(out, thresh=0.05):
    ys,xs=np.where(out[...,3]>thresh*255)
    return out[ys.min():ys.max()+1, xs.min():xs.max()+1]

def key_image(path):
    im=Image.open(path).convert('RGBA')
    rgba=np.array(im)
    border=np.concatenate([rgba[0],rgba[-1],rgba[:,0],rgba[:,-1]])
    if (border[:,3]<250).mean()>0.5:
        return crop_to_alpha(rgba), 'alpha'
    a=rgba[...,:3].astype(float)
    bgc=np.median(border[:,:3].astype(float),axis=0)
    dist=np.abs(a-bgc).max(2)
    near=dist<=14
    lab,_=ndi.label(near)
    edge=np.unique(np.concatenate([lab[0],lab[-1],lab[:,0],lab[:,-1]]))
    edge=edge[edge>0]
    fg=~np.isin(lab,edge)
    fg=ndi.binary_fill_holes(fg)
    # keep the largest foreground blob (the bottle)
    l2,n=ndi.label(fg)
    if n>1:
        sizes=ndi.sum(fg,l2,range(1,n+1)); fg=l2==(np.argmax(sizes)+1)
    band=ndi.binary_dilation(fg,iterations=2)&~ndi.binary_erosion(fg,iterations=2)
    alpha=fg.astype(float)
    est=np.clip(dist/40.0,0,1)
    alpha[band]=est[band]*(ndi.binary_dilation(fg,iterations=1)[band])
    alpha=ndi.gaussian_filter(alpha,0.6)
    alpha[~ndi.binary_dilation(fg,iterations=3)]=0
    alpha[ndi.binary_erosion(fg,iterations=3)]=1
    A=np.clip(alpha,0,1)[...,None]
    rgb=np.where(A>0.02,(a-(1-A)*bgc)/np.maximum(A,1e-3),0)
    rgb=np.clip(rgb,0,255)
    out=np.dstack([rgb,A[...,0]*255]).astype(np.uint8)
    return crop_to_alpha(out), 'keyed on #%02X%02X%02X'%tuple(int(v) for v in bgc)

def bottle_name(path):
    # christmas-night-2026/bottle_<name>.png -> <name>.png
    return os.path.basename(path).split('.')[0].replace('bottle_','')+'.png'

def fringe(out):
    # Outline pixels (alpha > 0.5 next to alpha < 0.1) that are near white.
    A=out[...,3]>127
    edge=A&ndi.binary_dilation(out[...,3]<26)
    rgb=out[...,:3].astype(int)
    light=(rgb.min(2)>=235)
    return int((edge&light).sum()), int(edge.sum())

if __name__=='__main__':
    import yaml
    os.makedirs(os.path.join(HERE,'bottles'),exist_ok=True)
    data=yaml.safe_load(open(os.path.join(REPO,'_data','christmas_night_2026.yml'),encoding='utf-8'))
    for w in data['wines']:
        out,how=key_image(os.path.join(REPO,'assets','tastings',w['image']))
        Image.fromarray(out,'RGBA').save(os.path.join(HERE,'bottles',bottle_name(w['image'])))
        f,e=fringe(out)
        print(bottle_name(w['image']),out.shape,how,f'light outline px {f}/{e}')
