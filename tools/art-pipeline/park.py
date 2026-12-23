import numpy as np,cairocffi as cairo,math,cv2
S=2048;X0,X1,Z0,Z1=-9.5,9.5,-8.825,7.175;kx=S/19;kz=S/16;rng=np.random.default_rng(11)
def noise(n,sig,s=S):  # smooth noise built small, upscaled
    k=max(8,int(s/sig));a=rng.normal(0,1,(k,k)).astype(np.float32);a=cv2.resize(a,(s,s),interpolation=cv2.INTER_CUBIC);return a/a.std()
fine=rng.normal(0,1,(S,S)).astype(np.float32);fine=cv2.GaussianBlur(fine,(0,0),.8);fine/=fine.std()
agg=(cv2.GaussianBlur((rng.random((S,S))>.985).astype(np.float32),(0,0),.9));agg/=agg.max()
lo=noise(1,400)*.5+noise(1,120)*.35+noise(1,40)*.25
def surf(col,amp=1): c=np.array(col,np.float32)[None,None];return c*(1+.05*lo*amp+.055*fine)[...,None]+agg[...,None]*26
asph=surf((104,103,101))
def draw(fn):
    sf=cairo.ImageSurface(cairo.FORMAT_A8,S,S);c=cairo.Context(sf);c.scale(kx,kz);c.translate(-X0,-Z0);c.set_source_rgba(1,1,1,1);fn(c);sf.flush();st=sf.get_stride();return np.frombuffer(bytes(sf.get_data()),np.uint8).reshape(S,st)[:,:S].astype(np.float32)/255
BL,HZ=-6.825,-5.25;zc=HZ+math.sqrt(6.75**2-6.6**2);a0,a1=math.atan2(zc-HZ,-6.6),math.atan2(zc-HZ,6.6)
def inside(c): c.move_to(-6.6,BL);c.line_to(-6.6,zc);c.arc_negative(0,HZ,6.75,a0,a1);c.line_to(6.6,BL);c.close_path();c.fill()
def court(c): c.rectangle(-7.5,BL,15,20);c.fill()
def paint(c): c.rectangle(-2.45,BL,4.9,5.8);c.fill()
def centre(c): c.arc(0,7.175,1.8,math.pi,2*math.pi);c.fill()
def lines(c):
    c.set_line_width(.055);c.rectangle(-7.5,BL,15,20);c.stroke();c.rectangle(-2.45,BL,4.9,5.8);c.stroke();c.arc(0,BL+5.8,1.8,0,math.pi);c.stroke();c.set_dash([.35,.3]);c.arc(0,BL+5.8,1.8,math.pi,2*math.pi);c.stroke();c.set_dash([])
    c.move_to(-6.6,BL);c.line_to(-6.6,zc);c.arc_negative(0,HZ,6.75,a0,a1);c.line_to(6.6,BL);c.stroke();c.arc(0,HZ,1.25,0,math.pi);c.stroke()
    for s in(-1,1):
        for z in(1.75,2.6,2.95,3.8,4.65): c.move_to(s*2.45,BL+z);c.line_to(s*2.62,BL+z);c.stroke()
    c.move_to(-7.5,7.175);c.line_to(7.5,7.175);c.stroke();c.arc(0,7.175,1.8,math.pi,2*math.pi);c.stroke()
img=asph
wear=np.clip(.93-.13*np.clip(lo-.7,0,3)-.05*np.abs(fine),0,1)
spots=[(0,-.95),(0,1.75),(-5.3,-.75),(5.3,-.75),(0,-4.2)] # paint is rubbed thin where people shoot from
Y,X=np.mgrid[0:S,0:S].astype(np.float32);WX=X/kx+X0;WZ=Y/kz+Z0;rub=sum(np.exp(-((WX-x)**2+(WZ-z)**2)/.5) for x,z in spots);wear=np.clip(wear-.22*rub*(1+.5*lo),0.2,1)
for m,col in((draw(court),(39,92,116)),(draw(inside),(196,98,60)),(draw(paint),(38,66,92)),(draw(centre),(196,98,60))):
    a=(m*wear)[...,None];img=img*(1-a)+surf(col,1.3)*a
a=(draw(lines)*np.clip(wear+.02,0,1)*.93)[...,None];img=img*(1-a)+surf((232,230,222),.5)*a
# cracks: random walks, dark with a pale lip, plus sealed joints
cr=np.zeros((S,S),np.uint8)
for _ in range(11):
    p=np.array([rng.random()*S,rng.random()*S]);d=rng.random()*6.28;pts=[p.copy()]
    for _ in range(int(rng.integers(30,130))): d+=rng.normal(0,.2);p=p+np.array([math.cos(d),math.sin(d)])*7;pts.append(p.copy())
    cv2.polylines(cr,[np.int32(np.array(pts)*8)],False,int(rng.integers(120,230)),1,cv2.LINE_AA,3)
cr=cv2.GaussianBlur(cr,(0,0),.7).astype(np.float32)/255;img=img*(1-.62*cr[...,None])
# scuffs from shoes and tyre-black ball marks
sc=np.zeros((S,S),np.uint8)
for _ in range(520):
    x,z=(rng.normal(0,3.2),rng.normal(-2,2.8));a=rng.random()*6.28;l=rng.uniform(4,22);q=np.array([(x-X0)*kx,(z-Z0)*kz]);cv2.line(sc,tuple(int(v) for v in q),tuple(int(v) for v in q+l*np.array([math.cos(a),math.sin(a)])),int(rng.integers(20,70)),2,cv2.LINE_AA)
img*=(1-.45*cv2.GaussianBlur(sc,(0,0),1.6).astype(np.float32)/255)[...,None]
# baked shadows of the trees behind the fence (sun low from the left)
sh=np.zeros((512,512),np.float32)
for (cx,cz,r) in((-9.6,-6.2,2.3),(-10.2,1.6,2.6),(-9.8,5.9,1.9)):
    for _ in range(420):
        a=rng.random()*6.28;q=r*math.sqrt(rng.random());x=cx+q*math.cos(a)*1.55;z=cz+q*math.sin(a)*.8;cv2.circle(sh,(int((x-X0)/19*512),int((z-Z0)/16*512)),int(rng.integers(2,6)),1,-1,cv2.LINE_AA)
sh=cv2.resize(cv2.GaussianBlur(sh,(0,0),1.8),(S,S),interpolation=cv2.INTER_CUBIC);img*=(1-np.clip(sh,0,1)[...,None]*np.array([.46,.42,.34],np.float32))
cv2.imwrite('out/park_court.jpg',np.clip(img,0,255).astype(np.uint8)[...,::-1],[cv2.IMWRITE_JPEG_QUALITY,88])
# grass ground, tileable-ish 1024
G=1024;g=rng.normal(0,1,(G,G)).astype(np.float32);g=cv2.GaussianBlur(g,(0,0),.8);g/=g.std();b=noise(1,60,G)*.6+noise(1,200,G)*.6
base=np.stack([96+14*g+17*b,112+17*g+13*b,48+10*g+5*b],-1);blades=np.zeros((G,G),np.uint8)
for _ in range(26000):
    x,y=rng.integers(0,G,2);a=rng.normal(-1.57,.5);l=rng.uniform(5,14);cv2.line(blades,(int(x),int(y)),(int(x+l*math.cos(a)),int(y+l*math.sin(a))),int(rng.integers(30,150)),1,cv2.LINE_AA)
base+=blades[...,None].astype(np.float32)*np.array([.33,.36,.13]);w=np.minimum(1,np.minimum(np.arange(G),G-1-np.arange(G))/70.)[None,:,None];base=base*w+np.roll(base,G//2,1)*(1-w);w=w.transpose(1,0,2);base=base*w+np.roll(base,G//2,0)*(1-w)
cv2.imwrite('out/park_grass.jpg',np.clip(base,0,255).astype(np.uint8)[...,::-1],[cv2.IMWRITE_JPEG_QUALITY,84])
# grass tuft sprite
sf=cairo.ImageSurface(cairo.FORMAT_ARGB32,256,128);c=cairo.Context(sf);c.set_line_cap(cairo.LINE_CAP_ROUND)
for _ in range(120):
    x=rng.uniform(12,244);h=rng.uniform(35,112)*(1-abs(x-128)/190);k=rng.uniform(.65,1.15);c.set_source_rgb(.44*k,.50*k,.19*k);c.set_line_width(rng.uniform(1.6,3.6));c.move_to(x,130);c.curve_to(x+rng.normal(0,5),128-h*.5,x+rng.normal(0,12),128-h*.8,x+rng.normal(0,22),128-h);c.stroke()
sf.write_to_png('/tmp/tuft.png');t=cv2.imread('/tmp/tuft.png',-1);cv2.imwrite('out/park_tuft.webp',t,[cv2.IMWRITE_WEBP_QUALITY,88])
# sky: brighten the 4k photo; lighting from the HDR version
k=cv2.imread('/tmp/env/spruit_sunrise_4k.hdr.jpg').astype(np.uint8);lut=np.clip((np.arange(256)/255.)**.62*255*1.04,0,255).astype(np.uint8);k=cv2.LUT(k,lut);k=k[:1240];cv2.imwrite('out/park_sky.jpg',cv2.resize(k,(4096,1240)),[cv2.IMWRITE_JPEG_QUALITY,84])
h=cv2.imread('/tmp/env/spruit_sunrise_1k.hdr',-1);cv2.imwrite('out/park_env.hdr',cv2.resize(h,(512,256),interpolation=cv2.INTER_AREA));g=h.mean(-1);y,x=np.unravel_index(cv2.GaussianBlur(g,(0,0),3).argmax(),g.shape);print('sun u,v',x/h.shape[1],y/h.shape[0],'peak',h.max())
