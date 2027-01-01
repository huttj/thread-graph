# Usage: kinds-export.py full|reserve   Tests on unseen threads (also the second kind), then trains the final net on everything.
import sys;WHAT=sys.argv[1];sys.argv=['x','net=named','ep=4','threads=4']+(['words=4000','pairs=1500','read=100','arm=new','end=1500'] if WHAT=='full' else ['words=0','pairs=0','read=100','arm=new']) # The reserve net knows no words: Firefox uses it when the image of the full net does not load.
exec(open('net/student5.py').read().split("if __name__=='__main__':")[0])
Z,R=[],[]
for f in range(4):
    net=fit(f);te=[i for i in real if fold[D[i]['g']]==f]
    with torch.no_grad():Z.append(whole(rounded(net).eval(),te));R+=te
Q=torch.cat(Z);print(WHAT,score(Q,R))
p=Q[:,:11];o=p.argsort(1,descending=True)
for lim in (.15,.2,.25,.3):
    k=[j for j in range(len(R)) if p[j,o[j,0]]>=.4 and p[j,o[j,1]]>=lim ];print(f'  second kind from {lim}: {len(k)/len(R):.2f} of posts, right {np.mean([int(o[j,1]) in AT[R[j]][0] for j in k]):.2f}, second or first right {np.mean([len({int(o[j,0]),int(o[j,1])}&set(AT[R[j]][0]))>0 for j in k]):.2f}')
q=Q[:,11:];c=[[0]*3 for _ in TONES]
for j,i in enumerate(R):
    a=int(q[j].argmax())
    if q[j,a]>=.5:c[a][0]+=1;c[a][1]+=a in AT[i][1]
print('  feelings from .5:',', '.join(f'{TONES[a]} {x[1]}/{x[0]}' for a,x in enumerate(c)))
if WHAT=='reserve': # Its limits: it shows only what was right in at least 80% of at least 8 unseen replies.
    SH=json.load(open(P+'kinds-limits.json'))['shift'];needs={};shown=right=0
    for h,(a,b) in enumerate(PART):
        q=(Q[:,a:b]*torch.tensor(SH[a:b]).exp()).numpy();q/=q.sum(1,keepdims=True);t=q.argmax(1);top=q.max(1);ok=np.array([t[j] in AT[i][h] for j,i in enumerate(R)])
        for k,n in enumerate((ACTS,TONES)[h]):
            if n=='neutral':continue
            needs[n]=next((round(float(l),2) for l in np.arange(.3,.91,.05) if ((t==k)&(top>=l)).sum()>=8 and ok[(t==k)&(top>=l)].mean()>=.8),2)
            m=(t==k)&(top>=needs[n]);shown+=m.sum();right+=ok[m].sum()
    json.dump(needs,open(P+'reserve-limits.json','w'));print('reserve shows',int(shown),'labels for',len(R),'replies,',int(right),'right',needs)
net=fit(4);n=rounded(net).eval();E=n.e.weight.data[1:];s=E.abs().amax(0)/7;K=torch.round(E/s).int();names=[w for w,_ in sorted(vocab.items(),key=lambda a:a[1])];R=[i for i,r in enumerate(D) if r['set'] in('real','feed')]
with torch.no_grad():
    Z=whole(n,R)
    # The nets in the app read the whole post.
    for i,t in json.load(open(P+'long.json')).items():
        if int(i) not in R:continue
        i=int(i);z=n(None,(torch.tensor([[vocab.get(w,1) for w in t]+[vocab[q] for q in (a+' '+b for a,b in zip(t,t[1:])) if q in vocab]]),X[i:i+1],A2[i:i+1] if END else None));Z[R.index(i)]=torch.cat([F.softmax(z[:,a:b],1) for a,b in PART],1)[0]
last={}
if END:E2=n.e2.weight.data[1:];s2=E2.abs().amax(0)/7;K2=torch.round(E2/s2).int();last=dict(ends=[w for w,_ in sorted(evocab.items(),key=lambda a:a[1])],endq=K2[1:].flatten().tolist(),endunknown=K2[0].tolist(),endstep=s2.tolist())
json.dump(dict(**last,words=names,dim=E.shape[1],q=K[1:].flatten().tolist(),unknown=K[0].tolist(),step=s.tolist(),mix=(n.f*3).tolist() if rank else None,scale=3,W1=n.a.tolist(),W2=n.b.tolist(),acts=ACTS,tones=TONES,parity=[[D[i]['text'],z.tolist()] for i,z in zip(R,Z)]),open(P+f'kinds-{WHAT}.json','w'));print(WHAT,'trained',f'{time.time()-t0:.0f}s')
