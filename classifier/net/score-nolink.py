# Compares nets with and without links in their input. "link" does not count as an answer or as a label, and posts that hold only a link do not count.
import sys,glob;sys.path.insert(0,'net');import numpy as np;from data3 import *
NOL=json.load(open(P+'nolink.json'));O=113090;rng=np.random.default_rng(0)
LAB=lambda i,q:set(AT[i][q])|set(SECOND.get(i,[[],[]])[q])-({8} if q==0 else set())
def labs(i,q):s=set(AT[i][q])|set(SECOND.get(i,[[],[]])[q]);return s-{8} if q==0 else s
def load(a,size):
    R={}
    for p in glob.glob(P+f'compare3/{a}-{size}-?-?.npy'):
        for r in np.load(p):z=r[1:].copy();z[8]=0;R.setdefault(int(r[0]),[]).append(z)
    return R
for size in('full','small'):
    Z={a:load(a,size) for a in('old','new','oldnolink','newnolink')};ok=[i for i in Z['old'] if all(i in z for z in Z.values()) and not(NOL[i] and not NOL[i]['t'])];g=np.array([D[i]['g'] for i in ok]);U=sorted(set(g))
    print(size,len(ok),'replies,',sum(bool(NOL[i]) for i in ok),'with a link and words')
    for q,w in((0,'does'),(1,'sounds')):
        use=np.array([bool(labs(i,q)) for i in ok]);H={a:np.array([np.mean([z[q*10:q*10+10].argmax() in labs(i,q) for z in Z[a][i]]) for i in ok]) for a in Z};b='old' if size=='full' else 'new';L=np.array([bool(NOL[i]) for i in ok])&use
        for a in H:
            d=(H[a]-H[b])*use;s=np.array([[d[g==u].sum(),use[g==u].sum()] for u in U]);k=s[rng.integers(0,len(U),(4000,len(U)))].sum(1);k=k[:,0]/k[:,1]
            print(f"  {w} {a:10} {H[a][use].mean():.3f}  against {b}: {d.sum()/use.sum():+.3f} ({np.percentile(k,2.5):+.3f} to {np.percentile(k,97.5):+.3f}) | posts with a link and words: {H[a][L].mean():.2f} of {L.sum()}")
