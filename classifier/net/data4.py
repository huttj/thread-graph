# data3.py with the eleven moves (.codinger/net/moves.json) in place of the ten kinds, and nine feelings: a text that was "mixed" has its two feelings now. An empty label means that nobody can read the text: then all moves are equal.
# relabel.json: the texts that reflect (as the first or the second move), and the two feelings of the mixed texts that are not warm and critical.
import json,numpy as np
from data3 import *
MOVES='asks informs argues objects urges tells plays praises criticizes connects reflects'.split();READ={int(k):v for k,v in json.load(open(P+'moves.json')).items()};NEW_LABELS=json.load(open(P+'relabel.json'));MIXED={int(k):v for k,v in NEW_LABELS['mixed'].items()}
for k,first in(('first',True),('second',False)):
    for i in NEW_LABELS['reflects'][k]:READ[i]=[([10]+[m for m in y if m!=10][:1]) if first else (y[:1]+[10]) for y in READ[i]]
def feel(i,y): # The feelings in the order without "mixed" (8). Two feelings in place of "mixed" count the same.
    v=np.zeros(10,'f4')
    for q,s in enumerate(soft(y)):
        if q!=8:v[q]+=s
        elif s:
            for m in MIXED.get(i,[0,3]):v[m]+=s/2
    return np.delete(v,8)
def label(i,q,both=True):
    if q:return (feel(i,AT0[i][1])+feel(i,SECOND0[i][1]))/2 if both and i in SECOND0 else feel(i,AT0[i][1])
    return np.mean([soft(y,11) if y else np.full(11,1/11,'f4') for y in READ[i]],0)
AT0,SECOND0=AT,SECOND;best=lambda v:[int(k) for k in np.argsort(-v,kind='stable')[:3] if v[k]>.25] or [int(v.argmax())]
AT=[a and [np.argsort(-label(i,0),kind='stable')[:max(1,min(2,int((label(i,0)>.25).sum())))].tolist() if any(READ[i]) else [99],best(feel(i,a[1]))] for i,a in enumerate(AT0)];SECOND={i:[AT[i][0],best(feel(i,y[1]))] for i,y in SECOND0.items()}
for r,a in zip(D,AT):r['at']=a
