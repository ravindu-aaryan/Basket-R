import sys,types
for n in ('mediapipe.tasks.cc','mediapipe.tasks.cc.metadata','mediapipe.tasks.cc.metadata.python','mediapipe.tasks.cc.metadata.python._pywrap_metadata_version'):
    sys.modules[n]=types.ModuleType(n)
m_=sys.modules['mediapipe.tasks.cc.metadata.python._pywrap_metadata_version']; m_.GetMinimumMetadataParserVersion=lambda b:'1.0.0'; sys.modules['mediapipe.tasks.cc.metadata.python']._pywrap_metadata_version=m_
import sys
from mediapipe.tasks.python.metadata.metadata_writers import metadata_writer as mw, metadata_info as mi, model_asset_bundle_utils as mb

import inspect
def add(src,dst,mean,std,label=None):
    b=open(src,'rb').read(); w=mw.MetadataWriter.create(bytearray(b)); w.add_general_info(src.split('/')[-1]); w.add_image_input([mean],[std])
    if label: 
        pass
    m,js=w.populate(); open(dst,'wb').write(m); print(dst,len(b),len(m)); return bytes(m)
G='/home/claude/basket-r/app/src/main/assets/game/vendor/mediapipe'
a=add('pose_det.tflite','pd.tflite',127.5,127.5); b=add(G+'/pose/pose_landmark_lite.tflite','pl.tflite',0,255)
z=lambda p,d: mb.create_model_asset_bundle(d,p)
z('pose.task',{'pose_detector.tflite':a,'pose_landmarks_detector.tflite':b})
c=add('palm_full.tflite','hd.tflite',0,255); d=add(G+'/hands/hand_landmark_full.tflite','hl.tflite',0,255)
z('hand.task',{'hand_detector.tflite':c,'hand_landmarks_detector.tflite':d})
