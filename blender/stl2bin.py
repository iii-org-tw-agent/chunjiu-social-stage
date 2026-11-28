# STL（Blender Z-up）→ 網頁用精簡格式（three.js Y-up，前方 +Z）
import struct, sys
src, dst = sys.argv[1], sys.argv[2]
f = open(src, 'rb'); f.read(80); n = struct.unpack('<I', f.read(4))[0]
verts, index, look = [], [], {}
for i in range(n):
    d = struct.unpack('<12fH', f.read(50))
    tri = []
    for k in range(3):
        x, y, z = d[3 + k * 3: 6 + k * 3]
        p = (round(x, 5), round(z, 5), round(-y, 5))
        if p not in look: look[p] = len(verts); verts.append(p)
        tri.append(look[p])
    if len(set(tri)) == 3: index.extend(tri)
mn = [min(v[k] for v in verts) for k in range(3)]; mx = [max(v[k] for v in verts) for k in range(3)]
out = open(dst, 'wb'); out.write(b'CJB1'); out.write(struct.pack('<II', len(verts), len(index))); out.write(struct.pack('<6f', *mn, *mx))
for v in verts: out.write(struct.pack('<3H', *[int(round((v[k] - mn[k]) / (mx[k] - mn[k]) * 65535)) for k in range(3)]))
out.write(struct.pack(f'<{len(index)}{"H" if len(verts) < 65536 else "I"}', *index))
print('verts', len(verts), 'tris', len(index) // 3, 'bbox', [round(v, 3) for v in mn + mx])
