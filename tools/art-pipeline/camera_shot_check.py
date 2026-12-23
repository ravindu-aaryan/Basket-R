from play import *
import json,sys
R=json.load(open('/tmp/footage.json'))
JS='''([L,skip,laps])=>{const G=__g,v=G.vision,log=[];let s0=G.g.shots,t0=__T,drive=0;const st=new Set();for(let lap=0;lap<laps;lap++){for(let i=0;i<L.length;i+=skip){__T+=1000/30*skip;v._msg({sky:'body',lm:L[i]});for(let k=0;k<2*skip;k++)G.step(1/60);st.add(v.st);if(G.g.shots>s0){s0=G.g.shots;log.push([lap,i,+G.g.power.toFixed(3),+(v.legs||0).toFixed(3),+v.high.toFixed(2),Math.round(v.ext)])}}for(let k=0;k<200;k++){__T+=16;G.step(1/60)}v.lastForm&&log.length&&lap==0&&log.push(v.lastForm)}return [log,[...st]]}'''
with game(extra='&nomates=1') as pg:
    ev=pg.evaluate; ev('()=>{window.__T=1e5;performance.now=()=>__T;const v=__g.vision;v.setStyle("shot");v.on=true}')
    for skip in (1,2,3):
        good=bad=0;tot=0
        for n,L in R.items():
            ev('()=>{__g.startGame("free");__g.vision.reset();__g.vision.ref.shot=0;__T+=5000}'); pg.wait_for_timeout(60); adv(pg,1.2)
            r,st=ev(JS,[L,skip,3]); shots=[x for x in r if isinstance(x,list)]
            if n[0]=='n': bad+=len(shots)
            else: tot+=3;good+=len({x[0] for x in shots});
            if skip==1 or (n[0]=='n' and shots) or (n[0]!='n' and len(shots)!=3): print(skip,n,len(shots),r[:5],'steps',st)
        print(f'== {30//skip} fps: real shots detected {good}/{tot}, false shots {bad}')
