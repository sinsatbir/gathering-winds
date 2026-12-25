"""Give a processed bird the texture of another download of the same Meshy mesh.
  swap_texture.py processed.gltf.json variant_raw.gltf.json out.gltf.json
(Meshy re-textures keep the mesh and UVs, so the processed geometry carries over as-is.)"""
import json,sys
base,var,out=sys.argv[1:4]
gb=json.load(open(base)); gv=json.load(open(var))
gb['images']=gv['images']
json.dump(gb,open(out,'w')); print(out,'texture',len(gv['images'][0].get('uri',''))//1024,'KB')
