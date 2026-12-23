from retarget import *
R={'m':Rig('out/jay.glb'),'f':Rig('out/mei.glb')};out={}
for s in 'mf':
    r=R[s];c=[];res=[]
    for n in ['cheer_01','cheer_02','cheer_03','cheer_04','cheer_05']:
        Q,H=rb(r,f'{s}_{n}')[:2]
        for i in range(0,len(Q),4):
            _,P=fk(r,Q[i],H[i]);l,q=P[B+'L Hand'],P[B+'R Hand'];c.append((min(l[1],q[1]),max(l[1],q[1]),n,i,Q[i],H[i]))
    c.sort(key=lambda x:-(x[0]*.6+x[1]*.4));up=[]
    for x in c:
        if all(x[2]!=u[2] or abs(x[3]-u[3])>12 for u in up): up.append(x)
        if len(up)==8:break
    print(s,[(round(x[0],2),round(x[1],2),x[2],x[3]) for x in up])
    cl=rb(r,s+'_claphands_01')[:2];idl=rb(r,s+'_idle_neutral_01')[:2]
    cr=[rb(r,s+'_cheer_04')[:2]]
    j=lambda Q,H:dict(q=np.round(Q,4).tolist(),h=np.round(H,4).tolist())
    out[s]=dict(up=[j(x[4],x[5]) for x in up],clap=[j(cl[0][i],cl[1][i]) for i in range(40,120,10)],idle=[j(idl[0][i],idl[1][i]) for i in range(0,320,40)])
json.dump(dict(bones=BONES,**out),open('crowd/pose.json','w'))
