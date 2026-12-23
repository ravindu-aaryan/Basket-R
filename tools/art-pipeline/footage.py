from playwright.sync_api import sync_playwright
import json,base64
# name, who, female, clip, camera, yaw, plan (seconds -> clip time)
F=dict(p=[0,1.2,3.0],l=[0,1.25,0],fov=42); LOW=dict(p=[0,.55,2.8],l=[0,1.3,0],fov=46)
S='s<1?.25:s<1+1.75?.25+(s-1):2.0'
C=[('ft','liam',0,'shotFT',F,0,S,3.4),('ft_low','aarav',0,'shotFT',LOW,0,S,3.4),('ft_turn','sofia',1,'shotFT',F,.5,S,3.4),('ft_far','marcus',0,'shotFT',dict(p=[0,1.2,4.4],l=[0,1.2,0],fov=42),0,S,3.4),
('a','jay',0,'shotA',F,0,'s<.9?.55:s<2.6?.55+(s-.9):2.25',3.2),('b','maya',1,'shotB',F,0,'s<.9?0:s<2.4?(s-.9):1.5',3.0),('ft_pause','mei',1,'shotFT',F,0,'s<1?.25:s<1.55?.25+(s-1):s<2.3?.8:s<3.5?.8+(s-2.3):2.0',3.9),
('n_fake','liam',0,'shotFT',F,0,'s<1?.25:s<1.5?.25+(s-1):s<1.9?.75:s<2.4?.75-(s-1.9):.25',3.2),('n_dribble','jay',0,'dribble',F,0,'s',3),('n_arms','sofia',1,'c_arms',F,0,'s',1.8),('n_roar','marcus',0,'c_roar',F,0,'s',3.2),('n_clap','dre',0,'clap',F,0,'s',3.6),('n_idle','maya',1,'idle',F,0,'s',2.5),('n_walk','liam',0,'walkF',F,0,'s',3),('n_pump','aarav',0,'c_pump',F,0,'s',2.8),('n_scratch','jay',0,'miss',F,0,'s',4.2),('n_run','mei',1,'run',F,0,'s',2.5),('n_dance','dre',0,'c_dance',F,0,'s',5)]
JS='''async(o)=>{const[nm,id,fem,clip,cam,yaw,plan,secs]=o;const I=await(await fetch('out/anim.json')).json(),B=await(await fetch('out/anim.bin')).arrayBuffer();
if(!window.W){window.W=new Worker('tv/p.js');window.ask=(m,t)=>new Promise(r=>{W.onmessage=e=>r(e.data);W.postMessage(m,t||[])});await ask({init:1});window.T0=1;S.background=new THREE.Color(0x8a93a0);R.setSize(640,480);const wall=new THREE.Mesh(new THREE.PlaneGeometry(30,20),new THREE.MeshStandardMaterial({color:0xb9b2a6}));wall.position.z=-2;S.add(wall)}
const g=await load(id,fem);await new Promise(r=>setTimeout(r,2200));g.scene.rotation.y=yaw;const c=new THREE.PerspectiveCamera(cam.fov,4/3,.1,40);c.position.set(...cam.p);c.lookAt(...cam.l);const k=I[fem?'f':'m'][clip],b=I.bones.map(n=>g.scene.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(n))),P=g.scene.getObjectByName('Bip01_Pelvis'),n=b.length*4,q=new Int16Array(B,k.q,k.n*n),h=new Float32Array(B,k.h,k.n*3),f=new Function('s','return '+plan),out=[];let pic;
for(let i=0;i<secs*30;i++){let t=f(i/30)*60;t=k.loop?t%k.n:Math.min(k.n-1,t);const a=Math.floor(t);b.forEach((x,m)=>x.quaternion.set(q[a*n+m*4],q[a*n+m*4+1],q[a*n+m*4+2],q[a*n+m*4+3]).normalize());P.position.set(h[a*3]-h[0],h[a*3+1],(h[a*3+2]-h[2])*.3);R.render(S,c);if(i==Math.floor(secs*15))pic=R.domElement.toDataURL('image/jpeg',.8);const im=await createImageBitmap(R.domElement);T0+=33;out.push((await ask({img:im,t:T0},[im])).lm)}
T0+=3000;S.remove(g.scene);return[out,pic]}'''
R={}
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',headless=True,args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']);pg=b.new_page();pg.on('pageerror',lambda e:print('PE',e));pg.goto('http://localhost:8767/bench.html?w=640&h=480')
    for c in C:
        l,pic=pg.evaluate(JS,list(c));R[c[0]]=l;open(f'/tmp/ft_{c[0]}.jpg','wb').write(base64.b64decode(pic.split(',')[1]));print(c[0],len(l),'seen',sum(x is not None for x in l),flush=True)
    b.close()
json.dump(R,open('/tmp/footage.json','w'))
