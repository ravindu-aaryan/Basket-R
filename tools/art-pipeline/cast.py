from common import *
from PIL import Image,ImageDraw,ImageFont,ImageFilter
import json,sys
OUT='/home/claude/work/out/'; os.makedirs(OUT,exist_ok=True)
F1='/home/claude/work/fonts/Teko.ttf'
CAST=[ # id,name,head src,num, jersey, trim, shorts, fem
 ('jay','JAY','Professions/Business_Male_05','23',(214,74,18),(255,214,120),(28,32,44),0),
 ('marcus','MARCUS','Adults/Male_Adult_12','34',(84,40,150),(250,196,50),(66,30,120),0),
 ('dre','DRE','Professions/Sports_Male_03','8',(18,18,22),(214,178,92),(18,18,22),0),
 ('aarav','AARAV','Professions/Medical_Male_01','11',(24,84,196),(255,255,255),(18,60,150),0),
 ('liam','LIAM','Adults/Male_Adult_16','30',(16,122,64),(245,240,215),(12,92,48),0),
 ('sofia','SOFIA','Professions/Sports_Female_01','7',(8,132,128),(255,255,255),(8,96,94),1),
 ('mei','MEI','Professions/Sports_Female_02','88',(196,26,38),(255,255,255),(130,14,24),1),
 ('maya','MAYA','Adults/Female_Party_02','5',(238,238,240),(210,40,60),(30,36,60),1)]
MB='Professions/Sports_Male_04'; FU='Professions/Sports_Female_02'; FL='Adults/Female_Adult_12'
def load(n,m,k,s,mode='RGB'): return np.asarray(Image.open(f'{A}{n}/Textures/{m}_{k}.tga').convert(mode).resize((s,s),Image.LANCZOS)).astype(np.float32)
def posmap(me,matfilter,S):
    d=me.data; uv=d.uv_layers.active.data; mw=me.matrix_world; P=np.full((S,S,3),np.nan,np.float32); N=np.zeros((S,S,3),np.float32)
    for p in d.polygons:
        if matfilter not in d.materials[p.material_index].name: continue
        li=list(p.loop_indices); vs=[np.array(mw@d.vertices[d.loops[l].vertex_index].co) for l in li]; ns=[np.array(mw.to_3x3()@d.vertices[d.loops[l].vertex_index].normal) for l in li]
        us=[np.array([uv[l].uv[0]%1.0001,1-uv[l].uv[1]%1.0001])*S for l in li]
        for k in range(1,len(li)-1):
            a,b,c=us[0],us[k],us[k+1]; den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
            if abs(den)<1e-9: continue
            x0,x1=int(max(0,min(a[0],b[0],c[0])-2)),int(min(S,max(a[0],b[0],c[0])+3)); y0,y1=int(max(0,min(a[1],b[1],c[1])-2)),int(min(S,max(a[1],b[1],c[1])+3))
            X,Y=np.meshgrid(np.arange(x0,x1)+.5,np.arange(y0,y1)+.5)
            w0=((b[1]-c[1])*(X-c[0])+(c[0]-b[0])*(Y-c[1]))/den; w1=((c[1]-a[1])*(X-c[0])+(a[0]-c[0])*(Y-c[1]))/den; w2=1-w0-w1
            e=1.5/ (abs(den)**.5+1e-6); m=(w0>-e)&(w1>-e)&(w2>-e)
            inside=(w0>=0)&(w1>=0)&(w2>=0); cur=P[y0:y1,x0:x1]; m&=inside|np.isnan(cur[...,0])
            cur[m]=(w0[...,None]*vs[0]+w1[...,None]*vs[k]+w2[...,None]*vs[k+1])[m]
            N[y0:y1,x0:x1][m]=(w0[...,None]*ns[0]+w1[...,None]*ns[k]+w2[...,None]*ns[k+1])[m]
    N/=np.linalg.norm(N,axis=-1,keepdims=True)+1e-9
    return P,N
def sat(c): mx=c.max(-1);mn=c.min(-1); return (mx-mn)/(mx+1),mx
def smooth(x,a,b): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def blurm(m,r): return np.asarray(Image.fromarray((np.clip(m,0,1)*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32)/255
def textimg(t,size,w,h):
    im=Image.new('L',(w,h),0); d=ImageDraw.Draw(im); f=ImageFont.truetype(F1,size); f.set_variation_by_axes([700]); b=d.textbbox((0,0),t,font=f); d.text(((w-b[2]-b[0])/2,(h-b[3]-b[1])/2),t,font=f,fill=255); return im
def decal(P,N,im,cx,cz,wm,hm,front):
    a=np.asarray(im).astype(np.float32)/255; h,w=a.shape; s=1 if front else -1
    u=((P[...,0]-cx)*s/wm+.5)*w; v=(.5-(P[...,2]-cz)/hm)*h
    ok=(u>=0)&(u<w-1)&(v>=0)&(v<h-1)&((N[...,1]<-.1) if front else (N[...,1]>.1))
    r=np.zeros(P.shape[:2],np.float32); r[ok]=a[v[ok].astype(int),u[ok].astype(int)]; return r
def skinmatch(img,src,dst):
    r=np.clip(dst/np.maximum(src,1),.05,1.5); o=img*r; l=img.mean(-1,keepdims=True)/src.mean(); return np.clip(o*(.85+.15*l),0,255)
def shade(lum,ref,col,k=1.0):
    r=np.clip(lum/ref,.25,1.7)[...,None]; r=1+(r-1)*k; return np.clip(np.array(col,np.float32)*r+np.clip(r-1.15,0,1)*40,0,255)
def kit(P,N,img,jm,sm,skin,c,fem,skinsrc,skindst,part):
    _,_,_,num,J,T,SH,_=c; lum=img.mean(-1)
    out=np.where(skin[...,None]>.5,skinmatch(img,skinsrc,skindst),img)
    z=P[...,2];x=P[...,0]; cy=.03 if not fem else .06
    if part=='all':
        lb=np.asarray(Image.fromarray(np.where(jm>.5,lum,60).astype(np.uint8)).filter(ImageFilter.MedianFilter(9))).astype(np.float32); hi=lb>62
        a_,b_=np.median(lum[(jm>.5)&hi]),np.median(lum[(jm>.5)&~hi]); lum=np.where(jm>.5,np.where(hi,lum/a_,lum/b_)*100,lum)
    if part=='low':
        for q in (sm,jm):
            bl=np.asarray(Image.fromarray(np.where(q>.5,lum,np.median(lum[q>.5])).astype(np.uint8)).filter(ImageFilter.GaussianBlur(14))).astype(np.float32); lum=np.where(q>.5,100+(lum/np.maximum(bl,8)*100-100)*.35,lum)
    j=shade(lum,np.nanmedian(lum[jm>.5]) if (jm>.5).any() else 128,J,.9)
    tr=np.array(T,np.float32)
    ang=np.abs(np.degrees(np.arctan2(np.abs(x),np.abs(P[...,1]-cy))))
    side=smooth(ang,66,68)*(np.abs(x)>.08)
    dk=np.array(SH if sum(SH)<sum(J)*.9 or sum(J)<120 else [v*.7 for v in J],np.float32)
    sh=np.clip(lum/ (np.nanmedian(lum[jm>.5]) if (jm>.5).any() else 128),.4,1.5)[...,None]
    j=j*(1-side[...,None])+dk*sh*side[...,None]
    pipe=((ang>62)&(ang<66)&(np.abs(x)>.08))[...,None]; j=np.where(pipe,tr*sh,j)
    if part!='low':
        fm=textimg(num,400,400,360); bm=textimg(num,480,480,430); nm=textimg(c[1],150,640,150); tm=textimg('SKYHOOPS',140,640,150)
        fz,bz=(1.235,1.18) if not fem else (1.19,1.16); k=1 if not fem else .86
        layers=[(fm,0,fz,.23*k,.21*k,1),(bm,0,bz,.31*k,.28*k,0),(nm,0,bz+.185*k,.30*k,.07*k,0),(tm,0,fz+.13*k,.25*k,.058*k,1)]
        for im,cx,cz,w,h,fr in layers:
            big=im.filter(ImageFilter.MaxFilter(13)) if im.size[1]>200 else im
            o=decal(P,N,big,cx,cz,w,h,fr)[...,None]; i=decal(P,N,im,cx,cz,w,h,fr)[...,None]
            if im.size[1]>200: j=j*(1-o)+dk*.55*sh*o
            j=j*(1-i)+tr*sh*i
    s=shade(lum,np.nanmedian(lum[sm>.5]) if (sm>.5).any() else 128,SH,.9)
    ss=((np.abs(x)>.135)&(np.abs(P[...,1]-cy)<.028)); s=np.where(ss[...,None],tr*np.clip(lum/200,.5,1.2)[...,None] if part!='low' else tr*sh,s)
    jm=blurm(jm,.8)[...,None]; sm=blurm(sm,.8)[...,None]
    return np.clip(out*(1-jm)*(1-sm)+j*jm+s*sm*(1-jm),0,255)
def save(a,f,q=88):
    im=Image.fromarray(a.astype(np.uint8)); im=im if (f.endswith(('_head.jpg','_body.jpg','_low.jpg'))) else im.resize((1024,1024),Image.LANCZOS); im.save(OUT+f,quality=83 if im.size[0]>1024 else q)
S=2048
def fill(img,P):  # dilate colours outside uv islands
    im=Image.fromarray(img.astype(np.uint8)); m=~np.isnan(P[...,0]); base=img*m[...,None]; w=m.astype(np.float32); acc=base.copy(); ww=w.copy()
    for r in (6,24):
        b=np.stack([np.asarray(Image.fromarray(base[...,k].astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))) for k in range(3)],-1).astype(np.float32); bw=np.asarray(Image.fromarray((w*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32)/255
        h=(ww<.5)&(bw>.03); acc[h]=b[h]/bw[h][:,None]; ww[h]=1
    return np.clip(acc,0,255)
def headskin(n,m,P,N,zlo,zhi):
    img=load(n,m,'color',P.shape[0]); s,v=sat(img); k=(P[...,2]>zlo)&(P[...,2]<zhi)&(N[...,1]<.2)&(v>45); return img,np.median(img[k],0)
only=sys.argv[1:]; first=True
for c in CAST:
    cid,nm,head,num,J,T,SH,fem=c
    if only and cid not in only: continue
    bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
    arm,hm=imp(head); hmat=[m.name for m in hm.data.materials if 'head' in m.name][0]; pre=hmat.split('_')[0]
    hP,hN=posmap(hm,'head',512)
    zc=(1.50,1.56) if not fem else (1.43,1.49)
    _,tone=headskin(head,hmat,hP,hN,*zc)
    ff=1.62 if not fem else 1.55; _,tf=headskin(head,hmat,hP,hN,ff,ff+.05); tone=tone*.45+tf*.55
    keepfaces(hm,lambda k,q:'body' not in k)
    himg=load(head,hmat,'color',S); HP,HN=posmap(hm,'head',S)
    if fem and cid!='mei':  # clothing painted on the bust -> skin / crew neck
        s,v=sat(himg); dark=(HP[...,2]<1.50)&((v<95)|(s<.16)); dark=blurm(dark.astype(np.float32),4)>.12; dark&=(HP[...,2]<1.47)|((HP[...,2]<1.5)&(np.abs(HP[...,0])>.05))
        col=np.array(J if cid=='maya' else tone,np.float32); himg[dark]=col*(.92 if cid=='maya' else 1)
    if cid=='aarav':
        ss_,vv=sat(himg); w_=(smooth(vv,60,120)*smooth(ss_,.12,.25))[...,None]; himg=himg*(1-w_)+himg*np.array([.84,.79,.74])*w_; tone=tone*np.array([.84,.79,.74])
    save(himg,cid+'_head.jpg',90)
    parts=[hm]
    if head not in(MB,FU):   # neck and chest that really belong to the kit body, tinted to this face
        cs,ct,lim=(MB,'m026_head',1.545) if not fem else (FU,'f013_head',1.468)
        ac,cm=imp(cs); keepfaces(cm,lambda k,q:'head' in k and q.z<lim); cP,cN=posmap(cm,'head',512)
        if fem: keepfaces(hm,lambda k,q:'opacity' in k or q.z>1.437)
        ci=load(cs,ct,'color',512); cz=(1.50,1.54) if not fem else (1.40,1.46); ok=(cP[...,2]>cz[0])&(cP[...,2]<cz[1])&(ci.max(-1)>60); ref=np.median(ci[ok],0)
        hz=(1.51,1.56) if not fem else (1.44,1.475); hp=(HP[...,2]>hz[0])&(HP[...,2]<hz[1])&(HN[...,1]<.2)&(himg.max(-1)>35); near=np.median(himg[hp],0) if hp.sum()>50 else tone
        w=np.nan_to_num(smooth(cP[...,2],1.45,1.53) if not fem else smooth(cP[...,2],1.38,1.455))[...,None]; tgt=near*w+tone*(1-w)
        o=np.clip(ci*np.clip(tgt/np.maximum(ref,1),.05,1.6),0,255); Image.fromarray(o.astype(np.uint8)).save(OUT+cid+'_chest.jpg',quality=88)
        cm.data.materials[[i for i,m in enumerate(cm.data.materials) if 'head' in m.name][0]].name='chest'; parts.append(cm)

    if any('opacity' in m.name for m in hm.data.materials):
        om=[m.name for m in hm.data.materials if 'opacity' in m.name][0]
        im=Image.open(f'{A}{head}/Textures/{om}_color.tga').resize((S,S),Image.LANCZOS); im.resize((1024,1024),Image.LANCZOS).save(OUT+cid+'_hair.webp',quality=86)
    if not fem:
        a2,b=imp(MB); keepfaces(b,lambda k,q:'body' in k); P,N=posmap(b,'body',S); img=load(MB,'m026_body','color',S)
        s,v=sat(img); z=P[...,2]; ok=~np.isnan(z); blue=(img[...,2]>img[...,0]*1.12)|((v<40)&(z>1.0)&(np.abs(P[...,0])<.22))
        jm=(ok&blue&(z>.8)).astype(np.float32); sm=(ok&(jm<.5)&(z>.5)&(z<1.0)&(s<.17)&(np.abs(P[...,0])<.3)).astype(np.float32)
        jm=(blurm(jm,2)>.5).astype(np.float32); sm=(blurm(sm,2.5)>.5).astype(np.float32)*(1-jm)
        skin=ok&(jm<.5)&(sm<.5)&(z>.115)&~((s<.16)&(z<.2)); src=np.median(img[skin&(np.abs(P[...,0])>.3)],0)
        o=fill(kit(P,N,img,jm,sm,skin.astype(np.float32),c,0,src,tone,'all'),P); save(o,cid+'_body.jpg')
        if first:
            save(load(MB,'m026_body','normal',S),'m_body_n.jpg',90); r=np.where(jm+sm>.5,225,np.where(skin,138,150)).astype(np.uint8); Image.fromarray(r).resize((512,512)).filter(ImageFilter.GaussianBlur(1)).save(OUT+'m_body_r.jpg',quality=85)
        b.data.materials[[i for i,m in enumerate(b.data.materials) if 'body' in m.name][0]].name='body'; parts.append(b)
    else:
        a2,b=imp(FU); keepfaces(b,lambda k,q:'body' in k and q.z>.945); P,N=posmap(b,'body',S); img=load(FU,'f013_body','color',S)
        s,v=sat(img); z=P[...,2]; ok=~np.isnan(z); jm=(ok&~((img[...,0]>img[...,2]*1.16)&(v>85))&(np.abs(P[...,0])<.25)&(z>.85)).astype(np.float32); jm=(blurm(jm,2)>.5).astype(np.float32)
        skin=ok&(jm<.5); src=np.median(img[skin&(np.abs(P[...,0])>.3)],0)
        save(fill(kit(P,N,img,jm,jm*0,skin.astype(np.float32),c,1,src,tone,'up'),P),cid+'_body.jpg'); rup=np.where(jm>.5,225,138)
        a3,l=imp(FL); keepfaces(l,lambda k,q:'body' in k and q.z<=1.0 and abs(q.x)<.3); P2,N2=posmap(l,'body',S); im2=load(FL,'f012_body','color',S)
        s,v=sat(im2); z=P2[...,2]; ok=~np.isnan(z); red=(im2[...,0]>im2[...,2]*1.18)&(v>90)
        hem=(ok&(z>.915)).astype(np.float32); sm=(ok&(z<=.915)&(z>.40)&~(red&(z<.52))).astype(np.float32); sm=(blurm(sm,2)>.5).astype(np.float32); 
        skin2=ok&(hem<.5)&(sm<.5)&(z>.13)&red; src2=np.median(im2[skin2],0)
        o=kit(P2,N2,im2,hem,sm,skin2.astype(np.float32),c,1,src2,tone,'low')
        shoe=ok&(z<.135)&~skin2; o[shoe]=np.clip(np.array(T,np.float32)*.35+im2[shoe]*1.0,0,255)
        save(fill(o,P2),cid+'_low.jpg')
        if not os.path.exists(OUT+'f_body_n.jpg'):
            save(load(FU,'f013_body','normal',S),'f_body_n.jpg',90); save(load(FL,'f012_body','normal',S),'f_low_n.jpg',90)
            Image.fromarray(rup.astype(np.uint8)).resize((512,512)).save(OUT+'f_body_r.jpg'); Image.fromarray(np.where(skin2,138,225).astype(np.uint8)).resize((512,512)).save(OUT+'f_low_r.jpg')
        b.data.materials[[i for i,m in enumerate(b.data.materials) if 'body' in m.name][0]].name='body'; l.data.materials[[i for i,m in enumerate(l.data.materials) if 'body' in m.name][0]].name='low'; parts+=[b,l]
    save(np.asarray(Image.open(f'{A}{head}/Textures/{hmat}_normal.tga').convert('RGB').resize((S,S),Image.LANCZOS)),cid+'_head_n.jpg',88)
    for m in hm.data.materials: m.name=m.name if m.name.startswith('chest') else 'hair' if 'opacity' in m.name else ('head' if 'head' in m.name else 'x_'+m.name)
    bpy.ops.object.select_all(action='DESELECT')
    for p in parts: p.select_set(True)
    bpy.context.view_layer.objects.active=hm; bpy.ops.object.join()
    for m in list(hm.modifiers): 
        if m.type=='ARMATURE': m.object=arm
    for o in list(bpy.data.objects):
        if o not in(hm,arm): bpy.data.objects.remove(o)
    for m in hm.data.materials:
        m.use_nodes=True; m.node_tree.nodes.clear(); ou=m.node_tree.nodes.new('ShaderNodeOutputMaterial'); pr=m.node_tree.nodes.new('ShaderNodeBsdfPrincipled'); m.node_tree.links.new(pr.outputs[0],ou.inputs[0])
    bpy.ops.object.material_slot_remove_unused()
    bpy.ops.object.select_all(action='DESELECT'); arm.select_set(True); hm.select_set(True); bpy.context.view_layer.objects.active=arm; bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    hm.name='player'; arm.name='rig'
    bpy.ops.export_scene.gltf(filepath=OUT+cid+'.glb',export_format='GLB',export_animations=False,export_yup=True,export_tangents=False,export_image_format='NONE',export_skins=True,export_morph=False)
    print('DONE',cid,'tone',tone.astype(int),os.path.getsize(OUT+cid+'.glb'),[m.name for m in hm.data.materials]); first=False
