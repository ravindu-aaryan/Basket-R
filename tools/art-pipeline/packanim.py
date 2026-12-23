from retarget import *
FP=30
def clips(sex):
    r=Rig('out/jay.glb' if sex=='m' else 'out/mei.glb');o={}
    def add(n,t,ev=None,loop=False): Q,H,v=t[:3];o[n]=dict(Q=Q,H=H,v=[round(float(x),3) for x in v],loop=loop,ev=ev or{})
    add('dribble',cmu(r,'006/06_13',440,503,loop=63),loop=True)
    add('walkF',cmu(r,'006/06_02',190,251,loop=61),loop=True)
    add('walkB',cmu(r,'006/06_06',14,74,loop=60),loop=True)
    add('sideA',cmu(r,'006/06_08',54,133,loop=79),loop=True)
    add('sideB',cmu(r,'006/06_09',58,135,loop=77),loop=True)
    # events are in seconds from clip start (captures sampled at 60 Hz)
    add('shotA',cmu(r,'006/06_15',84,226,aim=(170,182)),dict(set=(136-84)/60,dip=(150-84)/60,rel=(171-84)/60,land=(190-84)/60))
    add('shotB',cmu(r,'124/124_05',174,300,aim=(208,222)),dict(set=(181-174)/60,dip=(184-174)/60,rel=(206-174)/60,land=(226-174)/60))
    add('shotFT',cmu(r,'124/124_04',196,318,aim=(272,290)),dict(set=(232-196)/60,dip=(250-196)/60,rel=(268-196)/60,land=(279-196)/60))
    s=sex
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
json.dump(idx,open('out/anim.json','w'));open('out/anim.bin','wb').write(buf);print(len(buf))
