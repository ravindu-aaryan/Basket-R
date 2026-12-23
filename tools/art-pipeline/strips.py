import sys,numpy as np,cairocffi as cairo
from retarget import *
r=Rig('out/jay.glb')
PAR=[(B+a,B+b) for a,b in [('Pelvis','Spine2'),('Spine2','Neck'),('Neck','Head')]+[(f'{s} {x}',f'{s} {y}') for s in 'LR' for x,y in(('Clavicle','UpperArm'),('UpperArm','Forearm'),('Forearm','Hand'),('Thigh','Calf'),('Calf','Foot'),('Foot','Toe0'))]]
def strip(rows,out,n=18):
    W,H=1900,len(rows)*118;sf=cairo.ImageSurface(cairo.FORMAT_RGB24,W,H);c=cairo.Context(sf);c.set_source_rgb(1,1,1);c.paint();c.set_line_width(2)
    for k,(name,Q,Hp) in enumerate(rows):
        c.set_source_rgb(0,0,0);c.move_to(3,k*118+12);c.show_text(f'{name} {len(Q)}')
        for i in range(n):
            j=int((len(Q)-1)*i/(n-1));_,P=fk(r,Q[j],Hp[j]);ox,oy=60+i*102,k*118+108;x0=P[B+'Pelvis'][0]
            for a,b in PAR:
                p,q=P[a],P[b];c.set_source_rgb(*((.85,.1,.1) if ' R ' in b else (.1,.2,.85) if ' L ' in b else (0,0,0)));f=lambda v:(ox+(v[0]-x0)*46+v[2]*12,oy-v[1]*46);c.move_to(*f(p));c.line_to(*f(q));c.stroke()
            c.set_source_rgb(.4,.4,.4);c.move_to(ox-8,oy+9);c.show_text(str(j))
    sf.write_to_png(out)
if __name__=='__main__':
    rows=[]
    for n in ['dancing_cool','dancing_aggressive','dancing_neutral','dancing_silly','gestic_listen_excited_01','cheer_01','cheer_02','cheer_03','cheer_05','gestic_laugh_loud','idle_shake_arms_01','gestic_listen_angry_01']:
        Q,H=rb(r,'m_'+n)[:2];rows.append((n,Q,H))
    strip(rows,'/tmp/s1.png');rows=[]
    import glob
    for f in ['026/26_02','027/27_02','028/28_01','029/29_02','030/30_01','031/31_01','020/20_11','021/21_11','124/124_06','015/15_12','056/56_02']:
        try:
            n=sum(1 for l in open(f'/tmp/cmu/data/{f}.bvh',errors='ignore'))-190;n=n//2;e=min(n-3,2400);J,P,R=bvh.load(f'/tmp/cmu/data/{f}.bvh');N=len(P)-2;step=max(1,N//120)
            Q,H=cmu_fast(r,P,R,J,range(1,N,step));rows.append((f'{f} n{N}',Q,H))
        except Exception as ex: print(f,ex)
    strip(rows,'/tmp/s2.png')
