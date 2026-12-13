# Bottle cutouts for the bottle grid. Same logic as
# rhone-chapter/src/key.py:
#  - images that already carry transparency are only cropped to the bottle;
#  - opaque images are keyed against their own backdrop colour (sampled from
#    the border), keeping only backdrop-coloured pixels connected to the
#    border as background, so white labels and capsules survive. A 2px band
#    around the bottle gets a soft alpha and its colour is un-premultiplied
#    against the backdrop to remove the halo.
# Output goes to src/bottles/<tasting slug>__<file stem>.png. The source
# images in assets/tastings/ are only read, never written.
import os, sys, numpy as np
from PIL import Image
from scipy import ndimage as ndi
HERE=os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0,HERE)

def crop_to_alpha(out, thresh=0.05):
    ys,xs=np.where(out[...,3]>thresh*255)
    return out[ys.min():ys.max()+1, xs.min():xs.max()+1]

def key_image(path):
    rgba=np.array(Image.open(path).convert('RGBA'))
    border=np.concatenate([rgba[0],rgba[-1],rgba[:,0],rgba[:,-1]])
    if (border[:,3]<250).mean()>0.5:
        return crop_to_alpha(rgba), 'alpha'
    a=rgba[...,:3].astype(float)
    bgc=np.median(border[:,:3].astype(float),axis=0)
    dist=np.abs(a-bgc).max(2)
    lab,_=ndi.label(dist<=14)
    edge=np.unique(np.concatenate([lab[0],lab[-1],lab[:,0],lab[:,-1]]))
    fg=ndi.binary_fill_holes(~np.isin(lab,edge[edge>0]))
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
    rgb=np.clip(np.where(A>0.02,(a-(1-A)*bgc)/np.maximum(A,1e-3),0),0,255)
    out=np.dstack([rgb,A[...,0]*255]).astype(np.uint8)
    return crop_to_alpha(out), 'keyed on #%02X%02X%02X'%tuple(int(v) for v in bgc)

def bottle_name(path):
    # assets/tastings/<slug>/<file> -> <slug>__<file stem without extensions>
    slug=os.path.basename(os.path.dirname(path))
    return f"{slug}__{os.path.basename(path).split('.')[0]}.png"

if __name__=='__main__':
    import wines, chapter as build
    os.makedirs(os.path.join(HERE,'bottles'),exist_ok=True)
    for t in wines.load(build.CHAPTER['slug'],build.ORDER):
        for w in t['wines']:
            out,how=key_image(w['path'])
            Image.fromarray(out,'RGBA').save(os.path.join(HERE,'bottles',bottle_name(w['path'])),optimize=True)
            print(bottle_name(w['path']),out.shape[1],'x',out.shape[0],how)
