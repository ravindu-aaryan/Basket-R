from retarget import *
FP=60
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter1d
def up(Q,H,loop):  # 30 -> 60 fps with a cubic, so nothing moves in straight segments
    F=len(Q);t=np.arange(F+(1 if loop else 0));q=np.concatenate([Q,Q[:1]*np.sign((Q[:1]*Q[-1:]).sum(-1,keepdims=True))]) if loop else Q;h=np.concatenate([H,H[:1]]) if loop else H
    per=loop and np.allclose(q[0],q[-1],atol=1e-6);tt=np.arange(0,F if loop else F-.75,.5);k=dict(bc_type='periodic' if per else 'not-a-knot')
    if per:q[-1]=q[0];h[-1]=h[0]
    q=CubicSpline(t,q,axis=0,**k)(tt);return q/np.linalg.norm(q,axis=-1,keepdims=True),CubicSpline(t,h,axis=0,**k)(tt)
def soften(Q,H,loop,s=1.6): # remove marker jitter
    m='wrap' if loop else 'nearest'
    if loop:
        flip=(Q[0]*Q[-1]).sum(-1)<0
        if flip.any(): m='nearest'
    Q=gaussian_filter1d(Q,s,axis=0,mode=m);return Q/np.linalg.norm(Q,axis=-1,keepdims=True),gaussian_filter1d(H,s,axis=0,mode=m)
def run(r,name):
    z=np.load(f'/home/claude/work/anim/{name}.npz');nm=[str(x) for x in z['names']];pv=z['M'][:,nm.index(B+'Pelvis'),:3,3];tr=pv[-1]-pv[0];n=len(pv)-1;sp=np.linalg.norm(tr)/(n/30)
    M=z['M'].copy();M[:,:,:3,3]-=(np.arange(n+1)/n)[:,None,None]*tr;np.savez('/home/claude/work/anim/_run.npz',names=z['names'],M=M[:-1],rest=z['rest']);Q,H=rb(r,'_run')[:2];return Q,H,np.array([0,sp])
def align(r,Q,H): # start every gait with the left foot furthest forward so walk and run blend in step
    z=[fk(r,q,h)[1][B+'L Foot'][2]-h[2] for q,h in zip(Q,H)];k=int(np.argmax(z));return cont(np.roll(Q,-k,0)),np.roll(H,-k,0)
def clips(sex):
    r=Rig('out/jay.glb' if sex=='m' else 'out/mei.glb');o={}
    def add(n,t,ev=None,loop=False):
        Q,H,v=t[:3];src60=n in('dribble','walkF','walkB','sideA','sideB','shotA','shotB','shotFT','layup','c_three')
        if not src60: Q,H=up(Q,H,loop)
        if n in('walkF','run'): Q,H=align(r,Q,H)
        if src60: Q,H=soften(Q,H,loop)
        o[n]=dict(Q=Q,H=H,v=[round(float(x),3) for x in v],loop=loop,ev=ev or{})
    add('dribble',cmu(r,'006/06_13',440,503,loop=63),loop=True)
    add('walkF',cmu(r,'006/06_02',190,251,loop=61),loop=True)
    add('walkB',cmu(r,'006/06_06',14,74,loop=60),loop=True)
    add('sideA',cmu(r,'006/06_08',54,133,loop=79),loop=True)
    add('sideB',cmu(r,'006/06_09',58,135,loop=77),loop=True)
    # events are in seconds from clip start (captures sampled at 60 Hz)
    add('shotA',cmu(r,'006/06_15',84,226,aim=(170,182),drift='keep'),dict(set=(136-84)/60,dip=(150-84)/60,rel=(171-84)/60,land=(190-84)/60))
    add('shotB',cmu(r,'124/124_05',174,300,aim=(208,222),drift='keep'),dict(set=(181-174)/60,dip=(184-174)/60,rel=(206-174)/60,land=(226-174)/60))
    add('shotFT',cmu(r,'124/124_04',196,318,aim=(272,290),drift='keep'),dict(set=(232-196)/60,dip=(250-196)/60,rel=(268-196)/60,land=(279-196)/60))
    J_,P_,R_=bvh.load('/tmp/cmu/data/124/124_06.bvh');d=P_[200,0]-P_[140,0]
    add('layup',cmu(r,'124/124_06',138,262,yaw=-np.arctan2(d[0],d[2]),drift='keep'),dict(set=(172-138)/60,dip=(180-138)/60,rel=(203-138)/60,land=(228-138)/60))
    s=sex
    for n,src,a,b in(('c_roar','cheer_02',28,150),('c_arms','cheer_02',290,400),('c_pump','cheer_05',92,186),('c_dance','dancing_cool',56,300),('c_dance2','dancing_aggressive',66,300),('c_shrug','gestic_shrug_01',0,56),('c_hips','gestic_listen_angry_01',40,330)):
        S='m' if n in('c_roar','c_arms','c_pump') else s;z=np.load(f'/home/claude/work/anim/{S}_{src}.npz');b=min(b,len(z['M']));add(n,rb(r,f'{S}_{src}',a,b))
    add('run',run(r,s+('_run_neutral_02' if s=='m' else '_run_neutral')),loop=True)
    add('idle',rb(r,s+'_idle_breathe_01',loop=True),loop=True)
    add('idle2',rb(r,s+'_idle_neutral_01',0,200,loop=True),loop=True)
    add('clap',rb(r,s+'_claphands_01',20,140,loop=True),loop=True)
    add('cheer1',rb(r,s+'_cheer_03',loop=True),loop=True)
    add('cheer2',rb(r,s+'_cheer_05' ,loop=True),loop=True)
    add('cheer3',rb(r,s+'_cheer_04',loop=True),loop=True)
    add('miss',rb(r,s+'_idle_scratch_head_01'))
    return o
import sys
idx={'bones':BONES,'fps':FP,'m':{},'f':{}};buf=bytearray()
for sex in 'mf':
    for n,c in clips(sex).items():
        q=np.round(np.clip(c['Q'],-1,1)*32767).astype('<i2');h=c['H'].astype('<f4')
        while len(buf)%4: buf+=b'\0'
        idx[sex][n]=dict(n=len(q),q=len(buf),v=c['v'],loop=c['loop'],ev=c['ev']);buf+=q.tobytes()
        while len(buf)%4: buf+=b'\0'
        idx[sex][n]['h']=len(buf);buf+=h.tobytes()
        if sex=='m':print(n,len(q),c['v'],np.round([h[:,1].min(),h[:,1].max()],2),c['ev'])
# ---- finger shapes and facial expressions, read from the same captures (local joint rotations / head-space offsets)
def shapes(sex):
    r=Rig('out/jay.glb' if sex=='m' else 'out/mei.glb');Y=np.array([[1,0,0],[0,0,1],[0,-1,0]],float);o={}
    def worlds(name,f):
        z=np.load(f'/home/claude/work/anim/{sex}_{name}.npz');nm=[str(x) for x in z['names']];M=z['M'][f].astype(float);R=M[:,:3,:3]/np.linalg.norm(M[:,:3,:3],axis=1,keepdims=True);return nm,R,M[:,:3,3]
    def fingers(name,f):
        nm,R,_=worlds(name,f);d={}
        for i,b in enumerate(nm):
            if 'Finger' in b and 'Nub' not in b and b in r.L: d[b[6:]]=np.round(m2q(R[nm.index(r.par[b])].T@R[i]),4).tolist()
        return d
    def curl(d): return sum(2*np.degrees(np.arccos(min(1,abs(sum(a*b for a,b in zip(q,m2q(r.L[B+k]))))))) for k,q in d.items() if k[0]=='R')
    cand=[(curl(fingers(n,f)),n,f) for n in('cheer_01','cheer_02','cheer_05','dancing_cool','dancing_aggressive','claphands_01') for f in range(10,len(np.load(f'/home/claude/work/anim/{sex}_{n}.npz')['M'])-2,9)];cand.sort()
    o['fist']=fingers(*cand[-1][1:]);o['open']=fingers(*cand[0][1:]);print(sex,'open',cand[0],'fist',cand[-1])
    def face(name,f,ref=0):
        nm,R,P=worlds(name,f);_,R0,P0=worlds(name,ref);h=nm.index(B+'Head');d={}
        for i,b in enumerate(nm):
            if b in r.L and any(k in b for k in('Mouth','Jaw','Lip','Cheek','brow','Caninus','Masseter')) and 'Nub' not in b and r.par[b]:
                p=nm.index(r.par[b]);l=R[p].T@R[i];l0=R0[p].T@R0[i];dq=m2q(l@l0.T);dq=dq*np.sign(dq[3] or 1);dp=R[p].T@(P[i]-P[p])-R0[p].T@(P0[i]-P0[p]);d[b[6:]]=np.round(np.concatenate([dp,dq]),5).tolist()
        return d
    def best(name,bone,ax=None):
        z=np.load(f'/home/claude/work/anim/{sex}_{name}.npz');nm=[str(x) for x in z['names']];M=z['M'];h=nm.index(B+'Head');i=nm.index(B+bone);R=M[:,h,:3,:3]/np.linalg.norm(M[:,h,:3,:3],axis=1,keepdims=True);p=np.einsum('tji,tj->ti',R,M[:,i,:3,3]-M[:,h,:3,3]);return int(np.linalg.norm(p-p[0],axis=1).argmax())
    o['shout']=face('cheer_05',best('cheer_05','MBottomLip'));o['smile']=face('cheer_02',best('cheer_02','LMouthCorner'));o['laugh']=face('gestic_laugh_loud',best('gestic_laugh_loud','MBottomLip'));return o
idx['shapes']={x:shapes(x) for x in 'mf'}
json.dump(idx,open('out/anim.json','w'),separators=(',',':'));open('out/anim.bin','wb').write(buf);print(len(buf))
