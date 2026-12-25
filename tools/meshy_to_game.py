"""Meshy GLB -> compact glTF JSON for the game (data/birds/<name>.gltf.json).
Usage: python3 meshy_to_game.py in.glb out.gltf.json [--tris 12000] [--flip-z]
Simplifies with gltf-transform, keeps the base-colour texture (1024 JPEG), turns the bird so its
head points to -z (game convention), and embeds everything (the artifact host can't serve .glb)."""
import sys, subprocess, json, base64, io, os, tempfile, numpy as np, trimesh
args = sys.argv[1:]
src, dst = args[0], args[1]
tris = int(args[args.index('--tris') + 1]) if '--tris' in args else 12000
G = ['npx', '-y', '@gltf-transform/cli@4']
tmp = tempfile.mkdtemp()
def run(*a): subprocess.run(G + list(a), check=True, capture_output=True)
run('weld', src, f'{tmp}/a.glb')
n0 = len(list(trimesh.load(f'{tmp}/a.glb').geometry.values())[0].faces)
run('simplify', f'{tmp}/a.glb', f'{tmp}/b.glb', '--ratio', str(min(1, tris / n0 * 1.05)), '--error', '0.002')
run('resize', f'{tmp}/b.glb', f'{tmp}/c.glb', '--width', '1024', '--height', '1024')
m = list(trimesh.load(f'{tmp}/c.glb').geometry.values())[0]
P = np.array(m.vertices, np.float32); N = np.array(m.vertex_normals, np.float32)
UV = np.array(m.visual.uv, np.float32); UV[:, 1] = 1 - UV[:, 1]; F = np.array(m.faces, np.uint32)
# which end is the head? the wings sit nearer the head than the tail end
wing = np.abs(P[:, 0]) > 0.6 * np.abs(P[:, 0]).max()
zw = P[wing, 2].mean(); zmin, zmax = P[:, 2].min(), P[:, 2].max()
head_plus = (zmax - zw) < (zw - zmin)
if '--flip-z' in args: head_plus = not head_plus
if head_plus: P[:, 0] *= -1; P[:, 2] *= -1; N[:, 0] *= -1; N[:, 2] *= -1
img = m.visual.material.baseColorTexture.convert('RGB'); bb = io.BytesIO(); img.save(bb, 'JPEG', quality=84); jpg = bb.getvalue()
F = F.astype(np.uint16) if len(P) < 65536 else F
blobs = [P.tobytes(), N.tobytes(), UV.tobytes(), F.tobytes()]; offs = []; o = 0
for b in blobs: offs.append(o); o = (o + len(b) + 3) // 4 * 4
data = bytearray(o)
for b, of in zip(blobs, offs): data[of:of + len(b)] = b
n = len(P); ict = 5123 if F.dtype == np.uint16 else 5125
g = {"asset": {"version": "2.0", "generator": "Gathering Winds (from Meshy AI, CC BY 4.0)"}, "scene": 0, "scenes": [{"nodes": [0]}], "nodes": [{"mesh": 0}],
 "meshes": [{"primitives": [{"attributes": {"POSITION": 0, "NORMAL": 1, "TEXCOORD_0": 2}, "indices": 3, "material": 0}]}],
 "materials": [{"pbrMetallicRoughness": {"baseColorTexture": {"index": 0}, "metallicFactor": 0, "roughnessFactor": 1}, "doubleSided": True}],
 "textures": [{"source": 0, "sampler": 0}], "samplers": [{"magFilter": 9729, "minFilter": 9987}],
 "images": [{"mimeType": "image/jpeg", "uri": "data:image/jpeg;base64," + base64.b64encode(jpg).decode()}],
 "buffers": [{"byteLength": len(data), "uri": "data:application/octet-stream;base64," + base64.b64encode(bytes(data)).decode()}],
 "bufferViews": [{"buffer": 0, "byteOffset": offs[0], "byteLength": n * 12}, {"buffer": 0, "byteOffset": offs[1], "byteLength": n * 12},
   {"buffer": 0, "byteOffset": offs[2], "byteLength": n * 8}, {"buffer": 0, "byteOffset": offs[3], "byteLength": F.nbytes}],
 "accessors": [{"bufferView": 0, "componentType": 5126, "count": n, "type": "VEC3", "min": P.min(0).tolist(), "max": P.max(0).tolist()},
   {"bufferView": 1, "componentType": 5126, "count": n, "type": "VEC3"}, {"bufferView": 2, "componentType": 5126, "count": n, "type": "VEC2"},
   {"bufferView": 3, "componentType": ict, "count": F.size, "type": "SCALAR"}]}
open(dst, 'w').write(json.dumps(g))
print(f'{n} verts, {len(F)} tris, head was {"+" if head_plus else "-"}z, wing z {zw:.3f} range {zmin:.3f}..{zmax:.3f}, {os.path.getsize(dst)/1e6:.2f} MB')
img.resize((512, 512)).save(dst + '.preview.jpg')
