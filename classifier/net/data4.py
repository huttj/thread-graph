# data3.py with the ten moves (.codinger/net/moves.json) in place of the ten kinds. The feelings stay. An empty label means that nobody can read the text: then all moves are equal.
import json,numpy as np
from data3 import *
from data3 import label as old
MOVES='asks informs argues objects urges tells plays praises criticizes connects'.split();READ={int(k):v for k,v in json.load(open(P+'moves.json')).items()}
def label(i,q,both=True):
    if q:return old(i,q,both)
    return np.mean([soft(y) if y else np.full(10,.1,'f4') for y in READ[i]],0)
AT=[a and [np.argsort(-label(i,0),kind='stable')[:max(1,min(2,int((label(i,0)>.25).sum())))].tolist() if any(READ[i]) else [99],a[1]] for i,a in enumerate(AT)]
for r,a in zip(D,AT):r['at']=a
