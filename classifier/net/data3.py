# The folds and the soft labels of all3.json: shared by teacher3.py and compare3.py. Old threads keep the folds of teacher2.py; each newer thread is in another fold.
import json,numpy as np
P='../.codinger/net/';D=json.load(open(P+'all3.json'));SECOND={int(k):v for k,v in json.load(open(P+'second.json')).items()};AT=[r['at'] for r in D]
G=sorted({r['g'] for r in D if r['set']=='real' and r['y'] is not None});fold={g:i%4 for i,g in enumerate(np.random.RandomState(1).permutation(G))};NEW=sorted({r['g'] for r in D if r['set']=='real' and r['y'] is None});fold.update({g:k for k,g in enumerate(sorted(NEW,key=lambda g:-sum(r.get('g')==g for r in D)))})
fold.update({g:[3,2,0,1][fold[g]] for g in NEW}) # The largest new thread goes to the smallest fold.
def soft(y,k=10):
    Y=np.zeros(k,'f4')
    for w,q in zip({1:(1,),2:(.6,.4)}.get(len(y),(.5,.3,.2)),y):Y[q]+=w
    return Y/Y.sum()
def label(i,q,both=True): # Replies with two sets of labels get the mean of both.
    a=soft(AT[i][q]);return (a+soft(SECOND[i][q]))/2 if both and i in SECOND else a
