import numpy as np,cairocffi as cairo,math
from PIL import Image,ImageFilter
S=2048;X0,X1,Z0,Z1=-9.5,9.5,-8.825,7.175;kx=S/(X1-X0);kz=S/(Z1-Z0);rng=np.random.default_rng(4)
# maple strips running down the court
w=7;n=S//w+1;img=np.zeros((S,S,3),np.float32);yy=np.arange(S)
base=np.array([205,158,104],np.float32)
g1=rng.normal(0,1,(S//2,S));gr=np.asarray(Image.fromarray(((g1-g1.min())/np.ptp(g1)*255).astype(np.uint8)).resize((S,S)).filter(ImageFilter.GaussianBlur(1)),np.float32)
gr=np.asarray(Image.fromarray(gr.astype(np.uint8)).resize((S,S//24),Image.BOX).resize((S,S),Image.BICUBIC),np.float32);gr=(gr-gr.mean())/gr.std()
for i in range(n):
    a,b=i*w,min(S,(i+1)*w);y=-rng.integers(0,200)
    while y<S:
        L=int(rng.integers(90,300));t=rng.normal(0,1);c=base*(1+.045*t)+np.array([4,0,-6])*rng.normal(0,.6);y0,y1=max(0,y),min(S,y+L)
        if y1>y0: img[y0:y1,a:b]=c; img[max(0,y1-1):y1,a:b]*=.84
        y+=L
    img[:,a:a+1]*=.93
img*=(1+.022*gr)[...,None]
Y,X=np.mgrid[0:S,0:S];img=np.clip(img,0,255).astype(np.uint8)
bgra=np.dstack([img[...,::-1],np.full((S,S),255,np.uint8)]).copy();sf=cairo.ImageSurface(cairo.FORMAT_RGB24,S,S,data=bytearray(bgra.tobytes()));c=cairo.Context(sf)
c.scale(kx,kz);c.translate(-X0,-Z0)
NAVY=(.055,.085,.17);OR=(.93,.36,.09);WH=(.97,.97,.96)
def rect(x,z,w,h,col,a=1): c.rectangle(x,z,w,h);c.set_source_rgba(*col,a);c.fill()
BL=-6.825;HZ=-5.25
# painted apron
c.set_fill_rule(cairo.FILL_RULE_EVEN_ODD);c.rectangle(X0,Z0,19,16);c.rectangle(-7.5,BL,15,20);c.set_source_rgba(*NAVY,.93);c.fill()
# paint
rect(-2.45,BL,4.9,5.8,OR,.86)
# inside arc subtle tint
c.new_path();c.move_to(-6.6,BL);zc=HZ+math.sqrt(6.75**2-6.6**2);c.line_to(-6.6,zc);a0=math.atan2(zc-HZ,-6.6);c.arc_negative(0,HZ,6.75,a0,math.atan2(zc-HZ,6.6));c.line_to(6.6,BL);c.close_path();c.rectangle(-2.45,BL,4.9,5.8);c.set_source_rgba(.45,.24,.08,.16);c.fill()
c.set_line_width(.05)
def st(col=WH,w=.05): c.set_source_rgba(*col,1);c.set_line_width(w);c.stroke()
c.rectangle(-7.5,BL,15,20);st(w=.06)
c.rectangle(-2.45,BL,4.9,5.8);st()
c.arc(0,BL+5.8,1.8,0,math.pi);st()
c.set_dash([.35,.3]);c.arc(0,BL+5.8,1.8,math.pi,2*math.pi);st();c.set_dash([])
c.move_to(-6.6,BL);c.line_to(-6.6,zc);c.arc_negative(0,HZ,6.75,a0,math.atan2(zc-HZ,6.6));c.line_to(6.6,BL);st(w=.06)
c.arc(0,HZ,1.25,0,math.pi);st();c.move_to(-1.25,HZ);c.line_to(-1.25,HZ-.375);c.move_to(1.25,HZ);c.line_to(1.25,HZ-.375);st()
for s in(-1,1):
    for z in(1.75,2.6,2.95,3.8,4.65): c.move_to(s*2.45,BL+z);c.line_to(s*2.6,BL+z);st(w=.06 if z not in(2.6,) else .06)
c.move_to(-7.5,7.175);c.line_to(7.5,7.175);st(w=.05)
c.arc(0,7.175,1.8,math.pi,2*math.pi);c.set_source_rgba(*NAVY,.9);c.fill();c.arc(0,7.175,1.8,math.pi,2*math.pi);st()
ff=cairo.ToyFontFace('Teko')
import os
def text(t,x,z,size,col,a=1,rot=0,sx=1):
    from PIL import ImageDraw,ImageFont
    f=ImageFont.truetype('fonts/Teko.ttf',300);f.set_variation_by_axes([700]);bb=ImageDraw.Draw(Image.new('L',(9,9))).textbbox((0,0),t,font=f);im=Image.new('L',(bb[2]-bb[0],bb[3]-bb[1]));ImageDraw.Draw(im).text((-bb[0],-bb[1]),t,font=f,fill=255)
    h=size;wm=size*im.size[0]/im.size[1]*sx;al=np.asarray(im,np.float32)/255*a;arr=np.dstack([(al*255*v) for v in col[::-1]]+[al*255]).astype(np.uint8).copy()
    s2=cairo.ImageSurface(cairo.FORMAT_ARGB32,im.size[0],im.size[1],data=bytearray(arr.tobytes()));c.save();c.translate(x,z);c.rotate(rot);c.scale(wm/im.size[0],h/im.size[1]);c.translate(-im.size[0]/2,-im.size[1]/2);c.set_source_surface(s2);c.get_source().set_filter(cairo.FILTER_BEST);c.paint();c.restore()
text('SKYHOOPS',0,-7.85,1.0,(1,1,1),.95,sx=1.15)
text('BASKET-R',-8.55,0.2,.75,OR,.95,rot=-math.pi/2,sx=1.1);text('BASKET-R',8.55,0.2,.75,OR,.95,rot=math.pi/2,sx=1.1)
text('SKYHOOPS',-5.0,2.9,.62,NAVY,.8,sx=1.05);text('SKYHOOPS',5.0,2.9,.62,NAVY,.8,sx=1.05)
sf.flush();o=np.frombuffer(bytes(sf.get_data()),np.uint8).reshape(S,S,4)[...,:3][...,::-1].astype(np.float32)
o*= (1+.012*gr)[...,None];Image.fromarray(np.clip(o,0,255).astype(np.uint8)).save('out/court.jpg',quality=90)
# ball
W,H=1024,512;u,v=np.meshgrid((np.arange(W)+.5)/W*2*np.pi,(np.arange(H)+.5)/H*np.pi);x=np.sin(v)*np.cos(u);y=np.cos(v);z=np.sin(v)*np.sin(u)
sm=lambda d,w:1-np.clip((np.abs(d)-w)/(.012),0,1)
seam=np.maximum(sm(x,.016),sm(y,.016)); r=np.hypot(z,y*.80); 
for s in(1,-1): seam=np.maximum(seam,sm((np.arccos(np.clip(s*(z*1.0),-1,1))-np.radians(47)-.16*(np.abs(x)**2)),.02))
col=np.array([196,92,36],np.float32)*(1+.05*rng.normal(0,1,(H,W,1)));
# pebble bumps
N=26000;hgt=np.zeros((H,W),np.float32);vv=np.arccos(1-2*rng.random(N))/np.pi*H;uu=rng.random(N)*W
for a,b in zip(uu.astype(int),vv.astype(int)):
    hgt[b%H,a%W]=1
hgt=np.asarray(Image.fromarray((hgt*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.1)),np.float32);hgt=hgt/hgt.max()
col*=(.86+.35*hgt)[...,None];col=col*(1-seam[...,None])+np.array([26,20,18])*seam[...,None]
Image.fromarray(np.clip(col,0,255).astype(np.uint8)).save('out/ball.jpg',quality=88)
h2=hgt*.5*(1-seam)-seam*1.2;gx=(np.roll(h2,-1,1)-np.roll(h2,1,1))*1.6;gy=np.gradient(h2,axis=0)*3.2;nn=np.dstack([-gx,gy,np.ones_like(gx)]);nn/=np.linalg.norm(nn,axis=-1,keepdims=True)
Image.fromarray(((nn*.5+.5)*255).astype(np.uint8)).save('out/ball_n.jpg',quality=88)
