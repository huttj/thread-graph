# Finds the limit for each kind and feeling on unseen threads, and the correction for frequent answers. Writes kinds-limits.json.
import sys;sys.argv=['x','net=named','ep=4','threads=4','words=4000','pairs=1500','read=100','arm=new','end=1500']
exec(open('net/student5.py').read().split("if __name__=='__main__':")[0])
Q,R=[],[]
for f in range(4):
    net=fit(f);te=[i for i in real if fold[D[i]['g']]==f]
    with torch.no_grad():Q.append(whole(rounded(net).eval(),te));R+=te
Q=torch.cat(Q).numpy();np.savez(P+'unseen-moves.npz',Q=Q,R=np.array(R));W=torch.tensor(np.load(sorted(glob.glob(P+'teacher4/x*-4.npy'))[-1]).astype('f4'))[:,6:];PR=torch.cat([F.softmax(W[:,a:b],1).mean(0) for a,b in PART]).numpy();lim={}
for a,b,N,tau in((0,11,ACTS,.5),(11,20,TONES,.4)):
    y=[AT[i][int(a>0)] for i in R];p=Q[:,a:b]*PR[a:b]**-tau;p/=p.sum(1,keepdims=True);t=p.argmax(1);top=p[np.arange(len(R)),t];s=np.zeros(len(R),bool);ok=np.array([t[j] in y[j] for j in range(len(R))])
    for k in range(len(N)-(a>0)):
        best=.45 if ((t==k)&(top>=.45)).sum()<8 else .7 # A kind that is often wrong shows only when the net is very sure.
        for l in np.arange(.25,.71,.025):
            m=(t==k)&(top>=l)
            if m.sum()>=8 and ok[m].mean()>=.7:best=l;break
        lim[N[k]]=round(float(best),3);s|=(t==k)&(top>=best)
    print(f'all {ok.mean():.3f} | shown {s.mean():.2f}, right {ok[s].mean():.2f}',{N[k]:f'{int(ok[s&(t==k)].sum())}/{int((s&(t==k)).sum())}' for k in range(len(N)-(a>0))})
lim['asks']=max(lim['asks'],.4) # From .25 to .4, 72% to 81% are right, and few real questions go.
json.dump(dict(limits=lim,shift=[-.5*float(np.log(x)) for x in PR[:11]]+[-.4*float(np.log(x)) for x in PR[11:]]),open(P+'kinds-limits.json','w'));print(lim)
