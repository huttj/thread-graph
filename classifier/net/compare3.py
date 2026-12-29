# Current training (arm=old) against the new one (arm=new) on the same unseen threads. Saves the answers for each fold and seed: compare3.py arm=old|new size=full|small folds=0,1 seed=0
import sys;ARG=dict(a.split('=') for a in sys.argv[1:]);sys.argv=['x','net=named','ep=4','threads=2','arm='+ARG['arm'],'link='+ARG.get('link','1')]+(['words=4000','pairs=1500','read=100'] if ARG['size']=='full' else ['words=1000','pairs=200','rank=6','read=100'])
exec(open('net/student4.py').read());os.makedirs(P+'compare3',exist_ok=True);seed=int(ARG['seed'])
for f in map(int,ARG['folds'].split(',')):
    path=f"{P}compare3/{ARG['arm']}{'' if LINK else 'nolink'}-{ARG['size']}-{f}-{seed}.npy"
    if os.path.exists(path):print('reused',path);continue
    # The current training with all old threads (fold 4) is the one that is in the bookmarklet, so it answers for the newer threads.
    te=[i for i in real if (i>=OLD if f==4 else fold[D[i]['g']]==f and (BOTH or i<OLD))];net=fit(f,seed)
    with torch.no_grad():Z=whole(rounded(net).eval(),te).numpy()
    np.save(path+'.tmp.npy',np.concatenate([np.array(te)[:,None],Z],1));os.replace(path+'.tmp.npy',path);print(path,len(te),f'{time.time()-t0:.0f}s',flush=True)
