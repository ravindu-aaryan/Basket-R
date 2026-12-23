from playwright.sync_api import sync_playwright
import numpy as np,json,base64,io
from PIL import Image
buf=bytearray();idx=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',headless=True,args=['--no-sandbox']);pg=b.new_page();pg.on('pageerror',lambda e:print('PE',str(e)[:300]));pg.goto('http://localhost:8767/tree.html');print(pg.evaluate('presets'))
    for pr,seed,lv,sz in(('Ash Medium',7,14,4.2),('Oak Medium',21,14,4.6)):
        t=pg.evaluate('([a,b,c,d])=>make(a,b,c,d)',[pr,seed,lv,sz]);e={}
        h=max(t['bark']['box'][1][1],t['leaf']['box'][1][1])
        for n in('bark','leaf'):
            m=t[n];pos=(np.array(m['pos'],np.float32).reshape(-1,3)/h);nor=np.array(m['nor'],np.float32).reshape(-1,3);uv=np.array(m['uv'],np.float32).reshape(-1,2);ix=np.array(m['idx'],np.uint32)
            while len(buf)%4: buf+=b'\0'
            e[n]=dict(v=len(pos),i=len(ix),o=len(buf),tint=m['tint'],uvmax=float(uv.max()));buf+=np.round(pos*16000).astype('<i2').tobytes();buf+=b'\0'*(-len(buf)%4);e[n]['on']=len(buf);buf+=np.round(np.clip(nor,-1,1)*127).astype('i1').tobytes();buf+=b'\0'*(-len(buf)%4);e[n]['ou']=len(buf);buf+=uv.astype('<f4').tobytes();e[n]['oi']=len(buf);buf+=ix.astype('<u4').tobytes()
            if 'img' in m and not idx or n=='leaf': Image.open(io.BytesIO(base64.b64decode(m['img'].split(',')[1]))).save(f"out/park_{n}{len(idx) if n=='leaf' else ''}.webp",quality=88)
            print(pr,n,len(pos),len(ix)//3,hex(m['tint']),'uv',uv.min(0),uv.max(0))
        idx.append(e)
    b.close()
json.dump(idx,open('out/park_tree.json','w'));open('out/park_tree.bin','wb').write(buf);print(len(buf))
