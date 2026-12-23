from play import *
import json,sys
JS='''([mode,secs,who])=>{const G=__g,T=G.THREE,names=['R_Hand','L_Hand','R_Forearm','L_Forearm','Head','Pelvis','R_Foot','L_Foot'];const out={spikes:[],near:[],vis:[],yaw:[],balls:[]};let P=null,V=null,pv='',cp=null,py=null,pb=null,prevBall=null;const v=new T.Vector3();let cam=new T.Vector3();let step=0;const N=secs*60;let shots=0;let wait=0;
for(let f=0;f<N;f++){const m=G.me;if(G.g.phase!=='play')break;
 if(G.g.turn==='me'&&G.ball&&G.ball.state==='held'&&m.atSpot&&m.mode==='dribble'&&!G.g.charging){if(++wait>25){G.begin('meter');wait=0;step=40}}
 if(G.g.charging&&--step<=0){G.release(shots%4==3?.70:.78);shots++}
 G.step(1/60);
 const a=G.me,p=names.map(n=>{a.B[n].getWorldPosition(v);return[v.x,v.y,v.z]});
 if(G.me!==window.__lm){P=V=null;window.__lm=G.me}if(P){const nv=p.map((q,i)=>[0,1,2].map(k=>(q[k]-P[i][k])*60));if(V)nv.forEach((q,i)=>{const d=Math.hypot(...q.map((x,k)=>x-V[i][k]));if(d>3.2)out.spikes.push([f,names[i],+d.toFixed(1),a.mode,a.actClip&&a.mode=='act'?a.actClip:'',G.ball.state,+a.fade.toFixed(2),+a.speed.toFixed(1)])});V=nv}P=p;
 const c=G.camera.position,d=Math.hypot(c.x-a.at.x,c.z-a.at.z);if(d<1.6)out.near.push([f,+d.toFixed(2),a.mode]);
 for(const o of [G.opp,...G.mates])if(o&&o.root.visible){const e=Math.hypot(c.x-o.pos.x,c.z-o.pos.z);if(e<1.6)out.near.push([f,o.def.id,+e.toFixed(2)])}
 if(cp){const s=c.distanceTo(cp);if(s>.35)out.vis.push([f,'camera jump',+s.toFixed(1)])}cp=c.clone();
 const vs=JSON.stringify([G.balls.map(b=>b.m.visible),G.mates.map(m=>m.root.visible),G.opp&&G.opp.root.visible]);if(vs!==pv){out.vis.push([f,vs]);pv=vs}
 if(G.ball){const b=G.ball;if(prevBall===b&&pb){const s=pb.distanceTo(b.p)*60;if(s>16)out.balls.push([f,b.state,+s.toFixed(0)])}prevBall=b;pb=b.p.clone()}
 if(py!==null){const w=Math.abs(Math.atan2(Math.sin(a.yaw-py),Math.cos(a.yaw-py)))*60;if(w>9)out.yaw.push([f,+w.toFixed(1)])}py=a.yaw}
return {shots,...out}}'''
def go(mode,secs=45,who='jay'):
    with game(extra='&nomates=1') as pg:
        pg.evaluate(f'__g.setPlayer("{who}")'); pg.wait_for_timeout(2500); pg.evaluate(f'__g.startGame("{mode}")'); pg.wait_for_timeout(3500 if mode=='versus' else 300)
        r=pg.evaluate(JS,[mode,secs,who]); return r
if __name__=='__main__':
    for mode,who in [('contest','jay'),('versus','dre'),('world','mei')]:
        r=go(mode,45,who); print('==',mode,who,'shots',r['shots']); g={}
        for s in r['spikes']: g.setdefault((s[1],s[3],s[4],s[5]),[]).append((s[0],s[2],s[6],s[7]))
        for k,v in sorted(g.items(),key=lambda x:-max(q[1] for q in x[1]))[:22]: print(k,'n',len(v),'max',max(q[1] for q in v),v[:3])
        print('camera inside/near player',len(r['near']),r['near'][:6]); print('vis',r['vis'][:14]); print('ball',r['balls'][:10]); allv=sorted((q[2] for q in r['spikes']),reverse=True); print('SUMMARY spikes',len(allv),'worst',allv[:5]); print('yaw',len(r['yaw']),r['yaw'][:5])
