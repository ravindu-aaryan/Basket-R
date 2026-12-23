from playwright.sync_api import sync_playwright
import base64,io
from PIL import Image
JS='''async()=>{const I=await(await fetch('out/anim.json')).json(),B=await(await fetch('out/anim.bin')).arrayBuffer();const o=[];S.background=null;R.setClearColor(0,0);R.setSize(400,400);const c=new THREE.PerspectiveCamera(15,1,.1,20);
for(const[id,f]of[['jay',0],['marcus',0],['dre',0],['aarav',0],['liam',0],['sofia',1],['mei',1],['maya',1]]){const g=await load(id,f);await new Promise(r=>setTimeout(r,1500));const k=I[f?'f':'m'].idle;const q=new Int16Array(B,k.q,I.bones.length*4);I.bones.forEach((b,i)=>g.scene.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(b)).quaternion.set(q[i*4]/32767,q[i*4+1]/32767,q[i*4+2]/32767,q[i*4+3]/32767));g.scene.updateMatrixWorld(true);const h=new THREE.Vector3();g.scene.getObjectByName('Bip01_Head').getWorldPosition(h);c.position.set(.5,h.y+.06,2.35);c.lookAt(0,h.y+.0,0);R.render(S,c);o.push(R.domElement.toDataURL());S.remove(g.scene)}return o}'''
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',headless=True,args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']);pg=b.new_page();pg.goto('http://localhost:8767/bench.html?w=400&h=400');r=pg.evaluate(JS);b.close()
for i,u in enumerate(r): Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGBA').resize((236,236),Image.LANCZOS).save('/home/claude/basket-r/app/src/main/assets/game/models/'+['jay','marcus','dre','aarav','liam','sofia','mei','maya'][i]+'_face.webp',quality=88)
