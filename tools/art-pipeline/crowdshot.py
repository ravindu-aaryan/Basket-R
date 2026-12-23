from playwright.sync_api import sync_playwright
import base64,io,json
from PIL import Image
L=['Male_Adult_01','Female_Adult_01','Male_Adult_04','Female_Adult_03','Male_Adult_06','Female_Party_02','Male_Adult_12','Female_Adult_05','Male_Adult_07','Female_Adult_08','Male_Adult_10','Female_Adult_11','Male_Adult_17','Female_Adult_13','Male_Adult_08','Male_Adult_13']
JS='''async(L)=>{const P=await(await fetch('crowd/pose.json')).json();const {GLTFLoader:G}=window;const T=new THREE.TextureLoader();S.background=null;S.environmentIntensity=.7;
R.setClearColor(0,0);R.setPixelRatio(1);R.setSize(256,384);const cam=new THREE.OrthographicCamera(-.75,.75,1.125,-1.125,.1,30);cam.position.set(0,1.45,8);cam.lookAt(0,1.25,0);const out=[];
for(let i=0;i<L.length;i++){const n=L[i],sx=n[0]=='F'?'f':'m';const g=await loadRaw('crowd/'+n+'.glb');const ps=[];g.scene.traverse(o=>{if(o.isMesh){const k=o.material.name;ps.push(T.loadAsync('crowd/'+n+'_'+k+'.webp').then(t=>{t.flipY=false;t.colorSpace=THREE.SRGBColorSpace;o.material=new THREE.MeshStandardMaterial({map:t,roughness:.8,alphaTest:k=='hair'?.4:0,side:k=='hair'?2:0})}));o.frustumCulled=false}});await Promise.all(ps);S.add(g.scene);
for(const[k,j]of[['idle',i%8],['clap',i%8],['up',i%8],['up',(i+3)%8]]){const p=P[sx][k][j];P.bones.forEach((b,m)=>g.scene.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(b)).quaternion.set(...p.q[m]).normalize());g.scene.getObjectByName('Bip01_Pelvis').position.set(...p.h);R.render(S,cam);out.push(R.domElement.toDataURL('image/png'))}S.remove(g.scene)}return out}'''
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',headless=True,args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(); pg.on('pageerror',lambda e:print('PE',e)); pg.goto('http://localhost:8767/bench.html?w=256&h=384')
    r=pg.evaluate(JS,L); b.close()
W=Image.new('RGBA',(2048,768*1))
W=Image.new('RGBA',(2048,768),(0,0,0,0))
for i,u in enumerate(r):
    im=Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGBA').resize((128,192),Image.LANCZOS); W.paste(im,(i//4*128,i%4*192))
W.save('out/crowd.webp',quality=88); bg=Image.new('RGBA',W.size,(40,44,60,255)); bg.alpha_composite(W); bg.convert('RGB').save('/tmp/crowd.png')
