import numpy as np
def rot(ax,d):
    a=np.radians(d);c,s=np.cos(a),np.sin(a);z=np.zeros_like(a);o=np.ones_like(a)
    m={'X':[o,z,z,z,c,-s,z,s,c],'Y':[c,z,s,z,o,z,-s,z,c],'Z':[c,-s,z,s,c,z,z,z,o]}[ax]
    return np.stack(m,-1).reshape(a.shape+(3,3))
def load(p,step=2):
    t=open(p,errors='ignore').read().replace('\r','').split('\n');J=[];st=[];i=0;nc=0;end=False
    while True:
        w=t[i].split();i+=1
        if not w: continue
        if w[0] in('ROOT','JOINT'): J.append(dict(n=w[1],p=st[-1] if st else -1,ch=[]));st.append(len(J)-1);end=False
        elif w[0]=='End': end=True;st.append(-2)
        elif w[0]=='OFFSET':
            if st[-1]>=0: J[st[-1]]['o']=np.array(list(map(float,w[1:4])))
            else: J[st[-2]]['e']=np.array(list(map(float,w[1:4])))
        elif w[0]=='CHANNELS': J[st[-1]]['ch']=w[2:];J[st[-1]]['c0']=nc;nc+=int(w[1])
        elif w[0]=='}': st.pop()
        elif w[0]=='Frames:': n=int(w[1]);i+=1;break
    D=np.array([list(map(float,l.split())) for l in t[i:i+n] if l.strip()])
    D=np.concatenate([D[:1],D[1::step]])
    F=len(D);P=np.zeros((F,len(J),3));R=np.zeros((F,len(J),3,3))
    for k,j in enumerate(J):
        r=np.broadcast_to(np.eye(3),(F,3,3)).copy();off=np.broadcast_to(j['o'],(F,3)).copy()
        for c,ch in enumerate(j['ch']):
            v=D[:,j['c0']+c]
            if 'position' in ch: 
                if j['p']<0: off[:,'XYZ'.index(ch[0])]=v
            else: r=r@rot(ch[0],v)
        if j['p']<0: P[:,k]=off;R[:,k]=r
        else: P[:,k]=P[:,j['p']]+np.einsum('fij,fj->fi',R[:,j['p']],off);R[:,k]=R[:,j['p']]@r
    return J,P,R   # frame 0 = T-pose, then 60fps
