import bpy,bmesh,math,os,glob
import numpy as np
A='/tmp/rb/rocket/Assets/Avatars/'
def imp(n):
    before=set(bpy.data.objects); b=n.split('/')[1]
    bpy.ops.import_scene.fbx(filepath=A+n+'/Export/'+b+'.fbx')
    new=[o for o in bpy.data.objects if o not in before]
    arm=[o for o in new if o.type=='ARMATURE'][0]; me=[o for o in new if o.type=='MESH'][0]
    for m in me.data.materials: pass
    arm.animation_data_clear(); return arm,me
def texmat(m,path,alpha=False):
    m.use_nodes=True; nt=m.node_tree; nt.nodes.clear()
    out=nt.nodes.new('ShaderNodeOutputMaterial'); p=nt.nodes.new('ShaderNodeBsdfPrincipled'); t=nt.nodes.new('ShaderNodeTexImage')
    t.image=bpy.data.images.load(path); p.inputs['Roughness'].default_value=.6
    nt.links.new(t.outputs[0],p.inputs['Base Color']); nt.links.new(p.outputs[0],out.inputs[0])
    if alpha: nt.links.new(t.outputs[1],p.inputs['Alpha'])
def keepfaces(me,fn):
    """fn(matname, worldcenter)->bool"""
    bm=bmesh.new(); bm.from_mesh(me.data); mw=me.matrix_world
    kill=[f for f in bm.faces if not fn(me.data.materials[f.material_index].name.split('.')[0], mw@f.calc_center_median())]
    bmesh.ops.delete(bm,geom=kill,context='FACES'); bm.to_mesh(me.data); bm.free()
def world(sc,strength=.7):
    w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True
    bg=w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground'); bg.inputs[0].default_value=(.7,.75,.85,1); bg.inputs[1].default_value=strength
    s=bpy.data.objects.new('s',bpy.data.lights.new('s','SUN')); s.data.energy=2.5; s.rotation_euler=(math.radians(50),0,math.radians(30)); sc.collection.objects.link(s)
    c=bpy.data.objects.new('c',bpy.data.cameras.new('c')); sc.collection.objects.link(c); sc.camera=c; c.data.type='ORTHO'
    sc.render.engine='CYCLES'; sc.cycles.samples=12; sc.cycles.use_denoising=False
    return c
