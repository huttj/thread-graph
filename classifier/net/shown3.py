# What the bookmarklet would show: the saved answers of compare3.py with the correction and the limits of kinds-limits.json. Right = in either set of labels.
import sys,glob;sys.path.insert(0,'net');import numpy as np;from data3 import *
A='question claim argument pushback advice story joke reaction link remark'.split();T='warm amused hopeful critical angry sarcastic worried sad mixed neutral'.split();L=json.load(open(P+'kinds-limits.json'));sh=np.exp(np.array(L['shift']))
for size in('full','small'):
    for arm in('old','new'):
        Z=np.concatenate([np.load(p) for p in glob.glob(P+f'compare3/{arm}-{size}-?-?.npy')]);I=Z[:,0].astype(int);Z=Z[:,1:]*sh;o=[]
        for q,N in((0,A),(1,T)):
            p=Z[:,q*10:q*10+10];p=p/p.sum(1,keepdims=True);t=p.argmax(1);top=p.max(1);ok=np.array([k in AT[i][q] or k in SECOND.get(i,[[],[]])[q] for k,i in zip(t,I)]);s=np.array([a>=L['limits'].get(N[k],2) for a,k in zip(top,t)]);o.append(f"{'does' if q==0 else 'sounds'}: top answer right {ok.mean():.3f}, shown on {s.mean():.3f}, of these right {ok[s].mean():.3f}, wrong shown {(s&~ok).mean():.3f}")
        print(size,'now' if arm=='old' else 'new',len(I)//3,'|',' | '.join(o))
