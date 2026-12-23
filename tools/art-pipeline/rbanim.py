from common import *
import sys
D='/tmp/rb/rocket/Assets/Animations/all_animations_max_motextr_static/'; os.makedirs('/home/claude/work/anim',exist_ok=True)
for f in sorted(['/tmp/rb/rocket/'+l.strip() for l in open('/tmp/rb/an.txt')]):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.context.scene.render.fps=30
    bpy.ops.import_scene.fbx(filepath=f); n=os.path.basename(f)[:-8]
    a=[o for o in bpy.data.objects if o.type=='ARMATURE'][0]
    ac=bpy.data.actions; rg=ac[0].frame_range if len(ac) else None
    sc=bpy.context.scene; sc.frame_start,sc.frame_end=int(rg[0]),int(rg[1])
    out=[]; names=[b.name for b in a.pose.bones]
    for fr in range(int(rg[0]),int(rg[1])+1):
        sc.frame_set(fr); out.append([np.array(a.matrix_world@b.matrix) for b in a.pose.bones])
    rest=[np.array(a.matrix_world@b.matrix_local) for b in a.data.bones]
    np.savez('/home/claude/work/anim/'+n+'.npz',names=names,M=np.array(out,np.float32),rest=np.array(rest))
    print(n,len(out),len(names),rg[0],rg[1],len(ac))
