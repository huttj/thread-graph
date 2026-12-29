# Does the post that is answered help? The large net, with and without it, on labels made with it in view. Four folds of threads. Saves each part.
import json,time,os,re,numpy as np,torch,torch.nn as nn,torch.nn.functional as F
from transformers import AutoTokenizer,AutoModel
P='../.codinger/';O=P+'net/context/';os.makedirs(O,exist_ok=True);D=json.load(open(P+'net/all.json'));C=json.load(open(P+'context/rows.json'));AT=json.load(open(P+'net/at2.json'))
A='question claim argument pushback advice story joke reaction link remark'.split();T='warm amused hopeful critical angry sarcastic worried sad mixed neutral'.split()
for p in '1234':
    for l in open(P+f'context/labels{p}.txt'):i,a,t=l.rstrip('\n').split('\t');C[int(i)]['at']=([A.index(x) for x in a.strip().split('/')],[T.index(x) for x in t.strip().split('/')])
json.dump([c['at'] for c in C],open(P+'context/at.json','w'))
o=[c for c in C if c['i'] is not None];print('the parent in view changed the first label: does',round(np.mean([AT[c['i']][0][0]!=c['at'][0][0] for c in o]),2),'sounds',round(np.mean([AT[c['i']][1][0]!=c['at'][1][0] for c in o]),2),flush=True)
G=sorted({c['g'] for c in C});fold={g:i%4 for i,g in enumerate(np.random.RandomState(2).permutation(G))};print({f:sum(fold[c['g']]==f for c in C) for f in range(4)})
N='cardiffnlp/twitter-roberta-base-sentiment-latest';tok=AutoTokenizer.from_pretrained(N);t0=time.time();clean=lambda s:re.sub(r'https?://\S+','http',re.sub(r'@\w+','@user',s))
def enc(t,p):
    a=tok(clean(t),truncation=True,max_length=160)['input_ids'];return a if p is None else a+[2]+tok(clean(p),truncation=True,max_length=80)['input_ids'][1:]
class Net(nn.Module):
    def __init__(s):super().__init__();s.b=AutoModel.from_pretrained(N,add_pooling_layer=False);s.d=nn.Dropout(.1);s.o=nn.Linear(768,26)
    def forward(s,a,m,w):h=s.b(input_ids=a,attention_mask=m).last_hidden_state;w=w[...,None].float();return s.o(s.d((h*w).sum(1)/w.sum(1)))
def batch(x):
    n=max(len(i) for i,_ in x);a=torch.ones(len(x),n,dtype=torch.long);w=torch.zeros(len(x),n)
    for k,(i,l) in enumerate(x):a[k,:len(i)]=torch.tensor(i);w[k,:l]=1 # The answer comes from the words of the reply, which have seen the parent.
    return a.to('mps'),(a!=1).long().to('mps'),w.to('mps')
def target(y,k):
    Y=torch.zeros(k)
    for w,q in zip({1:(1,),2:(.6,.4)}.get(len(y),(.5,.3,.2)),y):Y[q]+=w
    return Y/Y.sum()*.95+.05/k
own=[r for r in D if r['set']=='own'];lab=[i for i,r in enumerate(D) if r['set']=='own' and AT[i]]
base=[(enc(r['text'],None),r['y'],None) for r in own]+[(enc(D[i]['text'],None),D[i]['y'],AT[i]) for i in lab]*3
for f in range(4):
    for ctx in(0,1):
        path=f'{O}{ctx}-{f}.npy'
        if os.path.exists(path):print('reused',ctx,f);continue
        torch.manual_seed(f);rng=np.random.default_rng(f);E=[enc(c['text'],(c['parent'] or '') if ctx else None) for c in C];ln=[len(enc(c['text'],None)) for c in C];tr=[k for k in range(len(C)) if fold[C[k]['g']]!=f];te=[k for k in range(len(C)) if fold[C[k]['g']]==f]
        X=[((e,len(e)),y,a) for e,y,a in base]+[((E[k],ln[k]),None,C[k]['at']) for k in tr]*4;net=Net().to('mps');B=[]
        for _ in range(2):o=rng.permutation(len(X));B+=[o[k:k+32] for k in range(0,len(o)-31,32)]
        opt=torch.optim.AdamW([dict(params=net.b.parameters(),lr=2e-5),dict(params=net.o.parameters(),lr=5e-4)],weight_decay=.01);b0=[2e-5,5e-4];net.train();last=time.time()
        for n,ix in enumerate(B):
            s=min(1,(n+1)/100)*(1-n/len(B))
            for g,l in zip(opt.param_groups,b0):g['lr']=l*s
            r=[X[i] for i in ix];z=net(*batch([x[0] for x in r]));L=0;j=[k for k,x in enumerate(r) if x[1] is not None];q=[k for k,x in enumerate(r) if x[2]]
            if j:L=L-(torch.stack([target(r[k][1],6) for k in j]).to('mps')*F.log_softmax(z[j,:6],1)).sum()/32
            if q:
                for a,b,v in((6,16,0),(16,26,1)):L=L-(torch.stack([target(r[k][2][v],10) for k in q]).to('mps')*F.log_softmax(z[q,a:b],1)).sum()/32*1.5
            opt.zero_grad();L.backward();nn.utils.clip_grad_norm_(net.parameters(),1);opt.step()
            if time.time()-last>30:last=time.time();print(f'[progress] part {f*2+ctx+1}/8, {n}/{len(B)} ({100*n//len(B)}%), {last-t0:.0f}s elapsed',flush=True)
        net.eval()
        with torch.no_grad():Z=np.concatenate([net(*batch([(E[k],ln[k]) for k in te[i:i+64]])).float().cpu().numpy() for i in range(0,len(te),64)])
        np.save(path,Z);a=np.mean([Z[n,6:16].argmax() in C[k]['at'][0] for n,k in enumerate(te)]);b=np.mean([Z[n,16:].argmax() in C[k]['at'][1] for n,k in enumerate(te)]);print(f"fold {f} {'with' if ctx else 'without'} the parent: {len(te)} replies, does {a:.3f} sounds {b:.3f}, {time.time()-t0:.0f}s",flush=True);del net,opt
R={}
for ctx in(0,1):
    s=[]
    for f in range(4):
        te=[k for k in range(len(C)) if fold[C[k]['g']]==f];Z=np.load(f'{O}{ctx}-{f}.npy');s+=[(k,Z[n,6:16].argmax() in C[k]['at'][0],Z[n,16:].argmax() in C[k]['at'][1]) for n,k in enumerate(te)]
    R[ctx]=sorted(s);print('with' if ctx else 'without','the parent, all',len(s),': does',round(np.mean([x[1] for x in s]),3),'sounds',round(np.mean([x[2] for x in s]),3),'| user threads: does',round(np.mean([x[1] for x in s if C[x[0]]['g'][0]=='D']),3),'sounds',round(np.mean([x[2] for x in s if C[x[0]]['g'][0]=='D']),3))
    for v,N_,q in((1,A,0),(2,T,1)):print('   ',{N_[c]:f"{sum(x[v] for x in s if C[x[0]]['at'][q][0]==c)}/{sum(C[x[0]]['at'][q][0]==c for x in s)}" for c in range(10)})
print('done')
