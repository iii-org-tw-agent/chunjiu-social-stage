# 精簡身體網格：12-bit 座標（逐軸差分）＋ 高水位差分索引（varint），再 gzip
import struct, sys, gzip
src, dst = sys.argv[1], sys.argv[2]
d = open(src, 'rb').read(); nv, ni = struct.unpack('<II', d[4:12]); bb = struct.unpack('<6f', d[12:36])
q = struct.unpack(f'<{nv*3}H', d[36:36 + nv * 6]); idx = struct.unpack(f'<{ni}H', d[36 + nv * 6:36 + nv * 6 + ni * 2])
q12 = [v >> SH for v in q]
SH = 0
out = bytearray(b'CJB2'); out += struct.pack('<II', nv, ni); out += struct.pack('<6f', *bb)
# 座標：每軸差分，zigzag varint
def varint(n):
    b = bytearray()
    while True:
        t = n & 0x7f; n >>= 7
        if n: b.append(t | 0x80)
        else: b.append(t); return b
for k in range(3):
    prev = 0
    for i in range(nv):
        v = q12[i * 3 + k]; dlt = v - prev; prev = v
        out += varint((dlt << 1) ^ (dlt >> 31) if dlt >= 0 else ((-dlt) << 1) - 1)
hw = 0
for i in idx:
    if i == hw: out += b'\x00'; hw += 1
    else: out += varint(hw - i)
g = gzip.compress(bytes(out), 9); open(dst, 'wb').write(g); print('raw', len(out), 'gz', len(g))
