# teacher3.py with the eleven moves (data4.py). Trains a language model on our labels, and saves its answers for all texts. One run for each fold: it never sees the threads of that fold.
# Saves each fold when it is done, so a second start continues. Fold 4 uses all threads (for the final net).
import json,time,os,sys,hashlib,numpy as np,torch,torch.nn as nn,torch.nn.functional as F
from transformers import AutoTokenizer,AutoModel
sys.path.insert(0,'net');from data4 import D,AT,SECOND,fold,label
O='../.codinger/net/teacher4/';os.makedirs(O,exist_ok=True)
EX=json.load(open('../.codinger/net/extra.json'))[:150000];key='x'+hashlib.md5((open(__file__).read()+open('net/data3.py').read()+open('net/data4.py').read()+json.dumps({str(k):v for k,v in __import__('data4').READ.items()})+json.dumps(SECOND)+open('../.codinger/net/relabel.json').read()+json.dumps([[r['text'],r['y'],r.get('at')] for r in D if r['set'] in('own','real')])).encode()).hexdigest()[:8]
N='cardiffnlp/twitter-roberta-base-sentiment-latest';tok=AutoTokenizer.from_pretrained(N);dev='mps' if torch.backends.mps.is_available() else 'cpu';t0=time.time()
import re
ids=[tok(re.sub(r'https?://\S+','http',re.sub(r'@\w+','@user',r['text'])),truncation=True,max_length=96)['input_ids'] for r in D]
if all(os.path.exists(f'{O}{key}-{f}.npy') for f in range(5)):print('all folds reused');raise SystemExit
ids+=[tok(re.sub(r'https?://\S+','http',re.sub(r'@\w+','@user',t)),truncation=True,max_length=96)['input_ids'] for t in EX];print(f'{len(ids)} texts ready, {time.time()-t0:.0f}s',flush=True)
def batch(ix):
    n=max(len(ids[i]) for i in ix);a=torch.ones(len(ix),n,dtype=torch.long)
    for k,i in enumerate(ix):a[k,:len(ids[i])]=torch.tensor(ids[i])
    return a.to(dev),(a!=1).long().to(dev)
class Net(nn.Module):
    def __init__(s):super().__init__();s.b=AutoModel.from_pretrained(N,add_pooling_layer=False);s.d=nn.Dropout(.1);s.o=nn.Linear(768,26)
    def forward(s,a,m):h=s.b(input_ids=a,attention_mask=m).last_hidden_state;w=m[...,None].float();return s.o(s.d((h*w).sum(1)/w.sum(1)))
def target(y,k):
    Y=torch.zeros(k)
    for w,q in zip({1:(1,),2:(.6,.4)}.get(len(y),(.5,.3,.2)),y):Y[q]+=w
    return Y/Y.sum()*.95+.05/k
for f in range(5):
    path=f'{O}{key}-{f}.npy'
    if os.path.exists(path):print(f'fold {f}: reused');continue
    torch.manual_seed(f);rng=np.random.default_rng(f);net=Net().to(dev);tr=[i for i,r in enumerate(D) if r['set']=='real' and fold[r['g']]!=f];own=[i for i,r in enumerate(D) if r['set']=='own'];lab=[i for i in own if D[i].get('at')]
    B=[]
    for _ in range(2):
        o=np.array(tr*3+own+lab*3);o=o[rng.permutation(len(o))];B+=[o[k:k+32] for k in range(0,len(o)-31,32)]
    opt=torch.optim.AdamW([dict(params=net.b.parameters(),lr=2e-5),dict(params=net.o.parameters(),lr=5e-4)],weight_decay=.01);base=[g['lr'] for g in opt.param_groups];net.train();last=time.time()
    for n,ix in enumerate(B):
        s=min(1,(n+1)/100)*(1-n/len(B))
        for g,l in zip(opt.param_groups,base):g['lr']=l*s
        z=net(*batch(ix));v=[k for k,i in enumerate(ix) if D[i]['y']];L=-(torch.stack([target(D[ix[k]]['y'],6) for k in v]).to(dev)*F.log_softmax(z[v,:6],1)).sum()/len(ix);j=[k for k,i in enumerate(ix) if D[i].get('at')]
        if j:
            for a,b,q in((6,17,0),(17,26,1)):L=L-(torch.stack([torch.tensor(label(int(ix[k]),q))*.95+.005 for k in j]).to(dev)*F.log_softmax(z[j,a:b],1)).sum(1).sum()/len(ix)*1.5
        opt.zero_grad();L.backward();nn.utils.clip_grad_norm_(net.parameters(),1);opt.step()
        if time.time()-last>30:last=time.time();print(f'[progress] fold {f+1}/5, training {n}/{len(B)} ({100*n//len(B)}%), {last-t0:.0f}s elapsed',flush=True)
    net.eval();P=np.zeros((len(ids),26),'f4');o=np.argsort([len(x) for x in ids])
    with torch.no_grad():
        for k in range(0,len(o),256):
            P[o[k:k+256]]=net(*batch(o[k:k+256])).float().cpu().numpy()
            if k//256%300==0:print(f'[progress] fold {f+1}/5, labels {k}/{len(o)} ({100*k//len(o)}%), {time.time()-t0:.0f}s elapsed',flush=True)
    np.save(path+'.tmp.npy',P.astype('f2'));os.replace(path+'.tmp.npy',path)
    if f<4:
        for n,te,Y in(('old threads, first labels',[i for i in SECOND if fold[D[i]['g']]==f],AT),('old threads, new labels',[i for i in SECOND if fold[D[i]['g']]==f],SECOND),('new threads',[i for i,r in enumerate(D) if r['set']=='real' and r['y'] is None and fold[r['g']]==f],AT)):print(f"fold {f} {n}: {len(te)} unseen replies: does {np.mean([P[i,6:17].argmax() in Y[i][0] for i in te]):.3f} sounds {np.mean([P[i,17:].argmax() in Y[i][1] for i in te]):.3f}, {time.time()-t0:.0f}s",flush=True)
    del net,opt
print('done',key)
