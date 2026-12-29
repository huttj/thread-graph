# Small nets that learn from the teacher's answers for 613,000 texts. The four folds of teacher.py. Usage: student2.py net=bag|vote|both d=12 hid=48 words=5000 pairs=2000
import json,sys,glob,time,copy,collections,os,numpy as np,torch,torch.nn as nn,torch.nn.functional as F
V=dict(a.split('=') for a in sys.argv[1:]);g=lambda k,d:type(d)(V.get(k,d));name=' '.join(sys.argv[1:]);torch.set_num_threads(g('threads',2));t0=time.time()
kind=g('net','bag');d=g('d',12);H=g('hid',48);deep=g('deep',0);NW=g('words',5000);NP=g('pairs',2000);ep=g('ep',4);T=g('temp',1.5);folds=[int(x) for x in V.get('folds','0,1,2,3').split(',')];lr0=g('lr',.004);extra=g('extra',1);READ=g('read',40);MAX=READ+READ//5
P='../.codinger/net/';D=json.load(open(P+'all.json'));AT=json.load(open(P+'at2.json'));toks=[r['t'] for r in D];X=np.array([r['x'] for r in D],'f4')
if extra:toks+=[l.split(' ') if l else [] for l in open(P+'extra-tokens.txt',encoding='utf8').read().split('\n')];toks=toks[:len(D)+150000];X=np.concatenate([X,np.fromfile(P+'extra-x.bin','u1').reshape(-1,31).astype('f4')[:150000]])
real=[i for i,r in enumerate(D) if r['set']=='real'];own=[i for i,r in enumerate(D) if r['set']=='own'];lab=[i for i in own if AT[i]];skip={i for i,r in enumerate(D) if r['set'] in('real','feed','invented-test','invented-test2')};pool=np.array([i for i in range(len(toks)) if i not in skip])
G=sorted({D[i]['g'] for i in real});fold={x:i%4 for i,x in enumerate(np.random.RandomState(1).permutation(G))}
people=set(open('net/people.txt').read().split())
def vocabulary():
    c=collections.Counter();c2=collections.Counter()
    for i in pool:t=toks[i];c.update(set(t));c2.update(set(zip(t,t[1:])))
    w=[a for a,_ in c.most_common() if a not in people and not(a.isdigit() and a!='0')][:NW];s=set(w);big=sum(c.values())
    # Pairs that stand together more often than their words alone would give.
    pr=sorted((q for q in c2.items() if q[1]>=150 and q[0][0] in s and q[0][1] in s),key=lambda q:-q[1]*np.log(q[1]*big/(c[q[0][0]]*c[q[0][1]])))[:NP]
    return {a:i+2 for i,a in enumerate(w+[a+' '+b for (a,b),_ in pr])}
vocab=vocabulary();A=np.zeros((len(toks),MAX),'i4')
for i,t in enumerate(toks):
    t=t[:READ];z=[vocab.get(w,1) for w in t]+([vocab[q] for q in (a+' '+b for a,b in zip(t,t[1:])) if q in vocab] if kind in('bag','vote','named') else []);z=z[:MAX] or [1];A[i,:len(z)]=z
A=torch.tensor(A,dtype=torch.long);X=torch.tensor(X);PART=((0,10),(10,20))
ACTS='question claim argument pushback advice story joke reaction link remark'.split();TONES='warm amused hopeful critical angry sarcastic worried sad mixed neutral'.split()
PC={int(k):v for k,v in json.load(open(P+'pieces.json')).items()};rank=g('rank',0)
J=json.load(open(P+'fancy.json'));W10=torch.tensor(J['W1'],dtype=torch.float);O={a:J['W2'][k] for k,a in enumerate(J['acts']+J['tones'])};hn=J['hidden']
def row(base=None,**k):
    v=[x*1. for x in O[base]] if base else [0.]*19
    for a,b in k.items():v[hn.index(a.replace('_',' ')) if a!='bias' else 18]+=b
    return v
# The start values of the 20 answers: the hand-made ones where they exist, and new ones by hand.
W20=torch.tensor([row('question'),row('claim'),row(gives_a_reason=2,states_a_fact=1,sees_danger=.5,sees_hope=.5),row('pushback'),row('advice'),row('story'),row(**{'friendly + trouble':1}),row(honest_praise=2,plain_insult=2),row('link'),row('remark'),
 row('warm'),row(**{'not + bad':.5}),row('hopeful'),row('cold'),row(plain_insult=2,angry_question=2,points_a_finger=2,honest_praise=-2),row('sarcastic'),row('worried'),row(sees_danger=1),row('mixed'),row('neutral')],dtype=torch.float);LK=g('lk',.001)
class Net(nn.Module):
    def __init__(s):
        super().__init__();s.d=nn.Dropout(g('drop',.1));e=rank or 20;s.e=nn.Embedding(len(vocab)+2,e,padding_idx=0);nn.init.normal_(s.e.weight,0,.1);s.e.weight.data[0]=0
        if kind=='vote':s.h=nn.Linear(31,H);s.o=nn.Linear(H,20)
        elif kind=='named':
            s.a=nn.Parameter(W10.clone());s.b=nn.Parameter(W20.clone())
            if rank:s.f=nn.Parameter(torch.randn(rank,20)*.5)
        elif kind in('conv','att'):
            s.pos=nn.Parameter(torch.zeros(MAX,d));L=g('layers',2)
            if kind=='conv':s.c=nn.ModuleList(nn.Conv1d(d,2*d,3,padding=2**i,dilation=2**i) for i in range(L))
            else:s.c=nn.ModuleList(nn.TransformerEncoderLayer(d,4,2*d,g('drop',.1),batch_first=True,norm_first=True) for _ in range(L))
            s.h=nn.Linear(31+2*d,H);s.more=nn.ModuleList();s.o=nn.Linear(H,20)
        else:
            s.h=nn.Linear(31+2*d,H);s.more=nn.ModuleList(nn.Linear(H,H) for _ in range(deep));s.o=nn.Linear(H,20)
    def forward(s,ix,given=None):
        a,Xs=(A[ix],X[ix]) if given is None else given;n=max(1,int((a>0).sum(1).max()));a=a[:,:n]
        if s.training:a=torch.where((torch.rand(a.shape)<.06)&(a>0),1,a)
        m=(a>0)[...,None];E=s.e(a)
        if kind=='conv':
            E=E*m
            for c in s.c:E=E+F.glu(c(E.transpose(1,2)),1).transpose(1,2)*m
        if kind=='att':
            E=E+s.pos[:a.shape[1]]
            for c in s.c:E=c(E,src_key_padding_mask=a==0)
        u=(E*m).sum(1)/m.sum(1).sqrt()
        if kind=='named':
            h=F.relu(Xs@s.a[:,:-1].T+s.a[:,-1]);u=u@s.f if rank else u;return u*3+s.d(h)@s.b[:,:-1].T+s.b[:,-1]
        if kind=='vote':return u*3+s.o(s.d(F.relu(s.h(X[ix]))))
        h=F.relu(s.h(s.d(torch.cat([u,E.masked_fill(~m,-1e4).amax(1),X[ix]],1))))
        for l in s.more:h=h+F.relu(l(s.d(h)))
        return s.o(s.d(h))
def hard(ix,z):
    L=0;rows=[(k,AT[i]) for k,i in enumerate(ix) if i<len(D) and AT[i]]
    if not rows:return 0
    for q,(a,b) in enumerate(PART):
        Y=torch.zeros(len(rows),10)
        for j,(_,y) in enumerate(rows):
            y=y[q]
            for w,c in zip({1:(1,),2:(.6,.4)}.get(len(y),(.5,.3,.2)),y):Y[j,c]+=w
        Y=Y/Y.sum(1,keepdim=True);L=L-((Y*.95+.005)*F.log_softmax(z[[k for k,_ in rows],a:b],1)).sum()/len(ix)
    return L
def train(net,ix,epochs,lr,rng,W,bs,hw):
    ix=np.array(ix);opt=torch.optim.Adam(net.parameters(),lr=lr);net.train();total=epochs*(len(ix)//bs);n=0
    for _ in range(epochs):
        o=rng.permutation(len(ix))
        for k in range(0,len(o)-bs+1,bs):
            b=ix[o[k:k+bs]];opt.param_groups[0]['lr']=lr*(1-n/total)*min(1,(n+1)/50);n+=1;z=net(torch.tensor(b));w=W[torch.tensor(b)].float()[:,6:]
            L=sum(-(F.softmax(w[:,a:e]/T,1)*F.log_softmax(z[:,a:e]/T,1)).sum(1).mean()*T*T for a,e in PART)
            if hw:L=L+hw*hard(b.tolist(),z)
            if kind=='named':L=L+LK*(((net.a-W10)**2).sum()+((net.b-W20)**2).sum())
            opt.zero_grad();L.backward();opt.step()
def rounded(net):
    n=copy.deepcopy(net)
    for k,p in n.named_parameters():
        if k=='e.weight':s=p.data.abs().amax(0).clamp(max=p.data.abs().flatten().kthvalue(int(p.numel()*.998)).values)/7;p.data=torch.clamp(torch.round(p.data/s),-7,7)*s
        else:s=p.data.abs().max()/127;p.data=torch.round(p.data/s)*s
    return n
def fit(f,seed=0):
    torch.manual_seed(seed);rng=np.random.default_rng(seed);W=torch.tensor(np.load(sorted(glob.glob(P+f'teacher2/x*-{f}.npy'))[-1])[:len(toks)]);net=Net();tr=[i for i in real if f==4 or fold[D[i]['g']]!=f]
    train(net,np.concatenate([pool,np.repeat(tr+own,3)]),ep,lr0,rng,W,512,0);train(net,tr*6+own+lab*3,2,lr0/5,rng,W,128,.3);return net
def enc(t):
    t=t[:READ];z=([vocab.get(w,1) for w in t]+[vocab[q] for q in (a+' '+b for a,b in zip(t,t[1:])) if q in vocab])[:MAX] or [1];return z+[0]*(MAX-len(z))
def whole(net,te):
    z=net(torch.tensor(te));return torch.cat([F.softmax(z[:,a:b],1) for a,b in PART],1)
def parts(net,te): # Reads each part, and adds the shares. Longer parts count more, and a part without much to say counts less.
    out=[]
    for i in te:
        p=PC[i] or [dict(t=[],x=[0]*31,w=1)];z=net(None,(torch.tensor([enc(q['t']) for q in p]),torch.tensor([q['x'] for q in p],dtype=torch.float)));Q=torch.cat([F.softmax(z[:,a:b],1) for a,b in PART],1);w=torch.tensor([max(1,q['w'])**.5 for q in p]);o=[]
        for a,b in PART:
            c=w*(1-.5*Q[:,b-1]);o.append((Q[:,a:b]*c[:,None]).sum(0)/c.sum())
        out.append(torch.cat(o))
    return torch.stack(out)
def score(Q,R):
    o=[]
    for q,(a,b) in enumerate(PART):
        p=Q[:,a:b];y=[AT[i][q] for i in R];top=p.argsort(1,descending=True);hit=np.mean([int(t[0]) in v for t,v in zip(top,y)]);two=np.mean([v[0] in t[:2].tolist() for t,v in zip(top,y)]);o.append(f"{'does' if q==0 else 'sounds'} {hit:.3f} (in two {two:.3f})")
        for lim in (.4,.5):
            m=(p.argmax(1)!=9)&(p.amax(1)>=lim);k=[j for j in range(len(R)) if m[j]];o.append(f"{lim}: {len(k)/len(R):.2f} right {np.mean([int(top[j][0]) in y[j] for j in k]):.2f}")
    return ' '.join(o)
if __name__=='__main__':
    Z,ZP,R=[],[],[]
    for f in folds:
        net=fit(f);te=[i for i in real if fold[D[i]['g']]==f];n=rounded(net).eval()
        with torch.no_grad():Z.append(whole(n,te));ZP.append(parts(n,te));R+=te
    Z,ZP=torch.cat(Z),torch.cat(ZP);size=(net.e.weight.numel()/2+sum(p.numel() for k,p in net.named_parameters() if k!='e.weight'))*4/3+sum(len(w.encode())*.6+1 for w in vocab)
    far=[k for k,i in enumerate(R) if len(toks[i])>40];mix=[(Z[k]+ZP[k])/2 for k in far];
    print(f'{name}: posts with more than 40 words ({len(far)})\n   whole {score(Z[far],[R[k] for k in far])}\n   parts {score(ZP[far],[R[k] for k in far])}\n   both  {score(torch.stack(mix),[R[k] for k in far])}')
    long=[k for k,i in enumerate(R) if len(PC[i])>1];print(f'{name} | {size/1024:.0f} KB {time.time()-t0:.0f}s\n   whole: {score(Z,R)}\n   long posts ({len(long)}), whole:    {score(Z[long],[R[k] for k in long])}\n   long posts, in parts: {score(ZP[long],[R[k] for k in long])}',flush=True)
