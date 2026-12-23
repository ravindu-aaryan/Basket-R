from common import *
from PIL import Image
L=['Male_Adult_01','Female_Adult_01','Male_Adult_04','Female_Adult_03','Male_Adult_06','Female_Party_02','Male_Adult_12','Female_Adult_05','Male_Adult_07','Female_Adult_08','Male_Adult_10','Female_Adult_11','Male_Adult_17','Female_Adult_13','Male_Adult_08','Male_Adult_13']
for n in L:
    bpy.ops.wm.read_factory_settings(use_empty=True); a,m=imp('Adults/'+n)
    for q in m.data.materials:
        b=q.name.split('.')[0]; op='opacity' in b; im=Image.open(f'{A}Adults/{n}/Textures/{b}_color.tga'); k='hair' if op else 'head' if 'head' in b else 'body'
        (im if op else im.convert('RGB')).resize((512,512),Image.LANCZOS).save(f'crowd/{n}_{k}.webp',quality=85); q.name=k
        q.use_nodes=True; q.node_tree.nodes.clear(); ou=q.node_tree.nodes.new('ShaderNodeOutputMaterial'); pr=q.node_tree.nodes.new('ShaderNodeBsdfPrincipled'); q.node_tree.links.new(pr.outputs[0],ou.inputs[0])
    for o in list(bpy.data.objects):
        if o not in(m,a): bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action='DESELECT'); a.select_set(True); m.select_set(True); bpy.context.view_layer.objects.active=a; bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    bpy.ops.export_scene.gltf(filepath=f'crowd/{n}.glb',export_format='GLB',export_animations=False,export_image_format='NONE')
