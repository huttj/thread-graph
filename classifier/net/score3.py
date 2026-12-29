# Compares the saved answers of compare3.py: current training against the new one, on replies from unseen threads. The range comes from drawing whole threads at random 4,000 times.
import sys,glob;sys.path.insert(0,'net');import numpy as np;from data3 import *
rng=np.random.default_rng(0);O=113090
for size in('full','small'):
    R={}
    for arm in('old','new'):
        for p in glob.glob(P+f'compare3/{arm}-{size}-*.npy'):
            if '.tmp' in p:continue
            for r in np.load(p):R.setdefault(int(r[0]),{}).setdefault(arm,[]).append(r[1:])
    ok=[i for i,v in R.items() if len(v)==2];print(f"{size}: {len(ok)} replies, seeds {({len(R[i]['old']) for i in ok},{len(R[i]['new']) for i in ok})}")
    for n,I,Y in(('old threads, first labels',[i for i in ok if i<O],AT),('old threads, new labels',[i for i in ok if i<O],SECOND),('new threads',[i for i in ok if i>=O],AT)):
        if not I:continue
        for q,w in((0,'does'),(1,'sounds')):
            H=np.array([[np.mean([z[q*10:q*10+10].argmax() in Y[i][q] for z in R[i][a]]) for a in('old','new')] for i in I]);g=np.array([D[i]['g'] for i in I]);U=sorted(set(g));S=np.array([(H[g==u].sum(0)).tolist()+[(g==u).sum()] for u in U]);d=[]
            for _ in range(4000):s=S[rng.integers(0,len(U),len(U))].sum(0);d.append((s[1]-s[0])/s[2])
            print(f"  {n} ({len(I)} from {len(U)}) {w}: now {H[:,0].mean():.3f} new {H[:,1].mean():.3f} difference {H[:,1].mean()-H[:,0].mean():+.3f} (95%: {np.percentile(d,2.5):+.3f} to {np.percentile(d,97.5):+.3f})")
