# Usage: kinds-export.py full|small   Tests on unseen threads (also the second kind), then trains the final net on everything.
import sys;WHAT=sys.argv[1];sys.argv=['x','net=named','ep=4','threads=4']+(['words=4000','pairs=1500','read=100'] if WHAT=='full' else ['words=1000','pairs=200','rank=6','read=100','arm=new']) # The small net learns from the newer threads too (student4.py). For the full net this was not better (score3.py).
exec(open('net/student3.py' if WHAT=='full' else 'net/student4.py').read().split("if __name__=='__main__':")[0])
Z,R=[],[]
for f in range(4):
    net=fit(f);te=[i for i in real if fold[D[i]['g']]==f]
    with torch.no_grad():Z.append(whole(rounded(net).eval(),te));R+=te
Q=torch.cat(Z);print(WHAT,score(Q,R))
p=Q[:,:10];o=p.argsort(1,descending=True)
for lim in (.15,.2,.25,.3):
    k=[j for j in range(len(R)) if p[j,o[j,0]]>=.4 and p[j,o[j,1]]>=lim and o[j,1]!=9];print(f'  second kind from {lim}: {len(k)/len(R):.2f} of posts, right {np.mean([int(o[j,1]) in AT[R[j]][0] for j in k]):.2f}, second or first right {np.mean([len({int(o[j,0]),int(o[j,1])}&set(AT[R[j]][0]))>0 for j in k]):.2f}')
q=Q[:,10:];c=[[0]*3 for _ in range(10)]
for j,i in enumerate(R):
    a=int(q[j].argmax())
    if q[j,a]>=.5:c[a][0]+=1;c[a][1]+=a in AT[i][1]
print('  feelings from .5:',', '.join(f'{TONES[a]} {x[1]}/{x[0]}' for a,x in enumerate(c)))
net=fit(4);n=rounded(net).eval();E=n.e.weight.data[1:];s=E.abs().amax(0)/7;K=torch.round(E/s).int();names=[w for w,_ in sorted(vocab.items(),key=lambda a:a[1])];R=[i for i,r in enumerate(D) if r['set'] in('real','feed')]
with torch.no_grad():Z=whole(n,R)
json.dump(dict(words=names,dim=E.shape[1],q=K[1:].flatten().tolist(),unknown=K[0].tolist(),step=s.tolist(),mix=(n.f*3).tolist() if rank else None,scale=3,W1=n.a.tolist(),W2=n.b.tolist(),acts=ACTS,tones=TONES,parity=[[D[i]['text'],z.tolist()] for i,z in zip(R,Z)]),open(P+f'kinds-{WHAT}.json','w'));print(WHAT,'trained',f'{time.time()-t0:.0f}s')
