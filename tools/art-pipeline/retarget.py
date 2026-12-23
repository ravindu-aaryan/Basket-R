import numpy as np,json,struct,bvh,sys
def glb(p):
    d=open(p,'rb').read(); l=struct.unpack('<I',d[12:16])[0]; return json.loads(d[20:20+l])
def q2m(q):
    x,y,z,w=q; return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
def m2q(M):
    M=np.asarray(M);K=np.empty(M.shape[:-2]+(4,4));m=lambda i,j:M[...,i,j]
    K[...,0,0]=m(0,0)-m(1,1)-m(2,2);K[...,1,1]=m(1,1)-m(0,0)-m(2,2);K[...,2,2]=m(2,2)-m(0,0)-m(1,1);K[...,3,3]=m(0,0)+m(1,1)+m(2,2)
    for a,b,v in[(0,1,m(0,1)+m(1,0)),(0,2,m(0,2)+m(2,0)),(1,2,m(1,2)+m(2,1)),(0,3,m(2,1)-m(1,2)),(1,3,m(0,2)-m(2,0)),(2,3,m(1,0)-m(0,1))]: K[...,a,b]=K[...,b,a]=v
    w,v=np.linalg.eigh(K/3);return v[...,:,3]
def swing(a,b):
    a=a/np.linalg.norm(a);b=b/np.linalg.norm(b);v=np.cross(a,b);c=a@b;K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]);return np.eye(3)+K+K@K/(1+c)
class Rig:
    def __init__(s,p):
        g=glb(p);N=g['nodes'];par={c:i for i,n in enumerate(N) for c in n.get('children',[])}
        order=[];st=[i for i in range(len(N)) if i not in par]
        while st: i=st.pop();order.append(i);st+=N[i].get('children',[])
        s.W={};s.P={};s.name=[];s.par={}
        for i in order:
            t=np.array(N[i].get('translation',[0,0,0]),float);r=q2m(N[i].get('rotation',[0,0,0,1]))
            nm=N[i]['name'];
            if i in par: pn=N[par[i]]['name'];s.par[nm]=pn;s.W[nm]=s.W[pn]@r;s.P[nm]=s.P[pn]+s.W[pn]@t
            else: s.par[nm]=None;s.W[nm]=r;s.P[nm]=t
            s.name.append(nm)
        s.L={n:(s.W[s.par[n]].T@s.W[n] if s.par[n] else s.W[n]) for n in s.name}
        s.O={n:(s.W[s.par[n]].T@(s.P[n]-s.P[s.par[n]]) if s.par[n] else s.P[n]) for n in s.name}
B='Bip01 '
MAP={B+'Pelvis':'Hips',B+'Spine':'LowerBack',B+'Spine1':'Spine',B+'Spine2':'Spine1',B+'Neck':'Neck1',B+'Head':'Head'}
for a,b in(('L','Left'),('R','Right')): MAP.update({f'{B}{a} Clavicle':b+'Shoulder',f'{B}{a} UpperArm':b+'Arm',f'{B}{a} Forearm':b+'ForeArm',f'{B}{a} Hand':b+'Hand',f'{B}{a} Thigh':b+'UpLeg',f'{B}{a} Calf':b+'Leg',f'{B}{a} Foot':b+'Foot',f'{B}{a} Toe0':b+'ToeBase'})
CH={'UpperArm':'Forearm','Forearm':'Hand','Thigh':'Calf','Calf':'Foot'}
SC={'Arm':'ForeArm','ForeArm':'Hand','UpLeg':'Leg','Leg':'Foot'}
BONES=list(MAP)
def yrot(a): c,s=np.cos(a),np.sin(a);return np.array([[c,0,s],[0,1,0],[-s,0,c]])
def cmu(rig,f,a,b,yaw=None,loop=0,aim=None,drift='zero',mirror=False):
    J,P,R=bvh.load(f'/tmp/cmu/data/{f}.bvh');n={j['n']:i for i,j in enumerate(J)};sc=1/1.0
    RT=R[0];PT=P[0]
    legS=PT[n['LeftUpLeg'],1]-PT[n['LeftFoot'],1];legT=rig.P[B+'L Thigh'][1]-rig.P[B+'L Foot'][1];k=legT/legS
    fr=np.arange(a,b+(1 if not loop else 0),1)
    if aim is not None:
        r=P[aim[0]:aim[1],n['RightHand']].mean(0)-P[aim[0]:aim[1],n['RightArm']].mean(0);yaw=-np.arctan2(r[0],r[2])
    elif yaw is None:
        sd=(P[a:b,n['LeftUpLeg']]-P[a:b,n['RightUpLeg']]).mean(0);yaw=-np.arctan2(-sd[2],sd[0])
    Y=yrot(yaw);C={}
    for bn,s in MAP.items():
        t=bn.split()[-1]
        if t in CH:
            side=bn.split()[1];pre='Left' if side=='L' else 'Right'
            d1=rig.P[f'{B}{side} {CH[t]}']-rig.P[bn];d2=PT[n[pre+SC[s[len(pre):]]]]-PT[n[s]];C[bn]=swing(d1,d2)
        elif t=='Hand': side=bn.split()[1];C[bn]=C[f'{B}{side} Forearm']
        else: C[bn]=np.eye(3)
    F=len(fr);out={};W={}
    dn=[0]
    if loop: 
        N2=b-a;bl=min(16,N2//2)
    def src(name,t):
        i=n[name];return Y@R[t,i]@RT[i].T
    Qs={bn:[] for bn in BONES};H=[]
    for t in fr:
        w={}
        for nm in rig.name:
            if nm in MAP:
                D=src(MAP[nm],t)
                w[nm]=D@C[nm]@rig.W[nm]
            else: w[nm]=(w[rig.par[nm]] if rig.par[nm] else np.eye(3))@rig.L[nm]
        for bn in BONES: Qs[bn].append(w[rig.par[bn]].T@w[bn])
        H.append(Y@(P[t,0]-P[a,0]*[1,0,1])*k)
    Q=np.stack([m2q(np.array(Qs[bn])) for bn in BONES],1);H=np.array(H)
    Q=cont(Q)
    if loop:  # close the loop by distributing the error
        t2=a+loop; q2=[];w={}
        for nm in rig.name:
            w[nm]=src(MAP[nm],t2)@C[nm]@rig.W[nm] if nm in MAP else (w[rig.par[nm]] if rig.par[nm] else np.eye(3))@rig.L[nm]
        q2=np.stack([m2q(w[rig.par[bn]].T@w[bn]) for bn in BONES]);h2=Y@(P[t2,0]-P[a,0]*[1,0,1])*k
        s=np.sign((q2*Q[-1]).sum(-1,keepdims=True));q2=q2*np.where(s==0,1,s)
        u=(np.arange(F)/F)[:,None,None]; Q=Q+(Q[:1]-q2[None])*u; Q/=np.linalg.norm(Q,axis=-1,keepdims=True); 
        vel=(h2-H[0])[[0,2]]/(loop/60); H=H+(H[:1]-h2[None])*u[:,0]
    elif drift=='zero':
        u=np.linspace(0,1,F)[:,None];u=u*u*(3-2*u); e=(H[-1]-H[0])*[1,0,1]; H=H-e*u; vel=np.zeros(2)
    else: vel=np.zeros(2)
    H=fk_ground(rig,Q,H)
    return Q,H,vel
def cont(Q):
    for i in range(1,len(Q)):
        s=(Q[i]*Q[i-1]).sum(-1)<0;Q[i][s]*=-1
    return Q
def fk(rig,q,h):
    W,P={}, {}
    for nm in rig.name:
        p=rig.par[nm]
        if p is None: W[nm]=rig.L[nm];P[nm]=rig.O[nm];continue
        l=q2m(q[BONES.index(nm)]) if nm in BONES else rig.L[nm]
        P[nm]=P[p]+W[p]@rig.O[nm];W[nm]=W[p]@l
        if nm==B+'Pelvis':P[nm]=h.copy()
    return W,P
FT=[B+'L Foot',B+'R Foot',B+'L Toe0',B+'R Toe0']
def fk_ground(rig,Q,H):
    lo=[];rest={f:rig.P[f][1] for f in FT}
    for q,h in zip(Q,H):
        _,P=fk(rig,q,h);lo.append(min(P[f][1]-rest[f] for f in FT))
    lo=np.array(lo);base=np.percentile(lo,12);H=H.copy();H[:,1]-=base
    pen=np.minimum(lo-base,0);H[:,1]-=pen   # never through the floor
    return H
def rb(rig,name,a=0,b=None,step=1,loop=False):
    z=np.load(f'/home/claude/work/anim/{name}.npz');nm=[str(x) for x in z['names']];M=z['M'][a:b:step].astype(float);Y=np.array([[1,0,0],[0,0,1],[0,-1,0]],float)
    R=M[...,:3,:3]/np.linalg.norm(M[...,:3,:3],axis=-2,keepdims=True);Rr=z['rest'][...,:3,:3];Rr=Rr/np.linalg.norm(Rr,axis=-2,keepdims=True)
    # animation file keeps the armature's -90 deg turn; undo so rest == avatar rest
    i=nm.index(B+'Pelvis');A=rig.W[B+'Pelvis']@(Y@Rr[i]).T
    err=max(np.degrees(np.arccos(np.clip((np.trace((A@Y@Rr[nm.index(x)]).T@rig.W[x])-1)/2,-1,1))) for x in BONES)
    G=np.einsum('ij,tbjk->tbik',A@Y,R);w={x:G[:,nm.index(x)] for x in BONES}
    Q=[]
    for x in BONES:
        p=rig.par[x];Pw=w[p] if p in w else np.broadcast_to(rig.W[p],w[x].shape)
        Q.append(m2q(np.einsum('tji,tjk->tik',Pw,w[x])))
    Q=cont(np.stack(Q,1));H=(M[:,i,:3,3])@(A@Y).T;H=H-H[:1]*[1,0,1]
    H[:,[0,2]]-=H[:,[0,2]].mean(0)
    if loop:
        F=len(Q);k=min(12,F//4)
        for j in range(k):
            u=(j+1)/(k+1);u=u*u*(3-2*u);t=F-k+j;q0=Q[0]*np.sign((Q[0]*Q[t]).sum(-1,keepdims=True));Q[t]=Q[t]*(1-u)+q0*u;H[t]=H[t]*(1-u)+H[0]*u
        Q/=np.linalg.norm(Q,axis=-1,keepdims=True)
    return Q,fk_ground(rig,Q,H),np.zeros(2),round(err,1)
def cmu_fast(rig,P,R,J,frames):
    n={j['n']:i for i,j in enumerate(J)};C={};RT=R[0];PT=P[0];k=(rig.P[B+'L Thigh'][1]-rig.P[B+'L Foot'][1])/(PT[n['LeftUpLeg'],1]-PT[n['LeftFoot'],1])
    for bn,s in MAP.items():
        t=bn.split()[-1]
        if t in CH: side=bn.split()[1];pre='Left' if side=='L' else 'Right';C[bn]=swing(rig.P[f'{B}{side} {CH[t]}']-rig.P[bn],PT[n[pre+SC[s[len(pre):]]]]-PT[n[s]])
        elif t=='Hand': C[bn]=C[f"{B}{bn.split()[1]} Forearm"]
        else: C[bn]=np.eye(3)
    Q=[];H=[]
    for t in frames:
        sd=P[t,n['LeftUpLeg']]-P[t,n['RightUpLeg']];Y=yrot(-np.arctan2(-sd[2],sd[0]));w={}
        for nm in rig.name: w[nm]=Y@R[t,n[MAP[nm]]]@RT[n[MAP[nm]]].T@C[nm]@rig.W[nm] if nm in MAP else (w[rig.par[nm]] if rig.par[nm] else np.eye(3))@rig.L[nm]
        Q.append(np.stack([m2q(w[rig.par[b]].T@w[b]) for b in BONES]));H.append(P[t,0]*[0,1,0]*k)
    return np.array(Q),fk_ground(rig,np.array(Q),np.array(H))
