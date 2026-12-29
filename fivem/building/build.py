#!/usr/bin/env python3
"""Generates the falafel shop building as CodeWalker XML + DDS textures (see README.md in this folder).

Local frame is the same as shared.lua: +x right, +y towards the kitchen, z = 0 is the walkable floor.
"""
import json, math, random, struct, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
NAME = 'pix_falafel_shop'
random.seed(4)

# ------------------------------------------------------------------ textures
S = 512
def noise(img, amount):
    n = Image.effect_noise(img.size, amount).convert('L')
    return Image.blend(img, Image.merge('RGB', [n] * 3), 0.10)
def flat(c, amount=30): return noise(Image.new('RGB', (S, S), c), amount)
def tiles(base, grout, n, jitter, alt=None, w=5):
    im = Image.new('RGB', (S, S), grout); d = ImageDraw.Draw(im); t = S // n
    for i in range(n):
        for j in range(n):
            c = alt if alt and (i + j) % 2 else base
            k = random.randint(-jitter, jitter)
            d.rectangle([i * t + w // 2, j * t + w // 2, (i + 1) * t - w // 2 - 1, (j + 1) * t - w // 2 - 1], fill=tuple(max(0, min(255, v + k)) for v in c))
    return noise(im, 18)
def planks(base, n, vertical=True):
    im = Image.new('RGB', (S, S), base); d = ImageDraw.Draw(im); t = S // n
    for i in range(n):
        k = random.randint(-14, 14); c = tuple(max(0, v + k) for v in base)
        d.rectangle([i * t, 0, (i + 1) * t - 1, S], fill=c)
        for _ in range(16):
            x = random.randint(i * t + 3, (i + 1) * t - 4); y = random.randint(-100, S)
            d.line([x, y, x, y + random.randint(60, 260)], fill=tuple(max(0, v - 14) for v in c))
        d.line([i * t, 0, i * t, S], fill=tuple(v // 2 for v in base), width=3)
    im = noise(im, 20)
    return im if vertical else im.rotate(90)
def stripes(a, b, n):
    im = Image.new('RGB', (S, S), a); d = ImageDraw.Draw(im); t = S // n
    for i in range(0, n, 2): d.rectangle([i * t, 0, (i + 1) * t - 1, S], fill=b)
    return noise(im, 14)
def leaves():
    im = Image.new('RGB', (S, S), (38, 66, 30)); d = ImageDraw.Draw(im)
    for _ in range(2600):
        x, y, r = random.randint(-10, S), random.randint(-10, S), random.randint(5, 13); g = random.randint(75, 150)
        d.ellipse([x, y, x + r, y + r * 0.6], fill=(g // 2, g, g // 3))
    return im
def oil():
    im = Image.new('RGB', (S, S), (196, 132, 30)); d = ImageDraw.Draw(im)
    for _ in range(420):
        x, y, r = random.randint(0, S), random.randint(0, S), random.randint(3, 16)
        d.ellipse([x, y, x + r, y + r], outline=(235, 185, 80), width=2)
    return im.filter(ImageFilter.GaussianBlur(1))

# name: (image, metres covered by one repeat)
TEX = {
    'plaster': (flat((236, 222, 192), 60), 3.0),
    'green': (planks((52, 108, 62), 8), 1.6),
    'floor': (tiles((196, 112, 74), (120, 84, 62), 4, 9, (222, 196, 158)), 2.0),
    'tile': (tiles((240, 242, 236), (178, 184, 178), 8, 4, w=4), 1.6),
    'wood': (planks((134, 86, 48), 6), 1.2),
    'stone': (tiles((168, 160, 146), (112, 106, 98), 4, 10), 2.4),
    'metal': (noise(Image.new('RGB', (S, S), (178, 184, 188)), 24).filter(ImageFilter.BoxBlur(2)), 1.0),
    'roof': (flat((96, 92, 88), 90), 3.0),
    'awning': (stripes((250, 242, 220), (200, 54, 29), 4), 1.0),
    'leaves': (leaves(), 1.0),
    'oil': (oil(), 0.8),
    'dark': (flat((48, 34, 24), 20), 1.0),
    'lamp': (Image.new('RGB', (S, S), (255, 226, 170)), 1.0),
}

def dds(img, path):
    """DXT1 with a full mip chain, compressed by Pillow one level at a time."""
    from io import BytesIO
    data, level, size = b'', 0, S
    while size >= 4:
        b = BytesIO(); img.resize((size, size), Image.LANCZOS).convert('RGB').save(b, 'DDS', pixel_format='DXT1')
        data += b.getvalue()[128:]; size //= 2; level += 1
    head = struct.pack('<4s7I44x', b'DDS ', 124, 0x1 | 0x2 | 0x4 | 0x1000 | 0x20000 | 0x80000, S, S, S * S // 2, 0, level)
    head += struct.pack('<2I4s5I', 32, 4, b'DXT1', 0, 0, 0, 0, 0) + struct.pack('<5I', 0x401008, 0, 0, 0, 0)
    assert len(head) == 128
    path.write_bytes(head + data)
    return level

# ------------------------------------------------------------------ geometry
mesh = {k: {'v': [], 'i': []} for k in TEX}
solids = []

def quad(mat, pts, uv=None):
    """pts counter-clockwise seen from the front"""
    (ax, ay, az), (bx, by, bz), (cx, cy, cz) = pts[:3]
    u = (bx - ax, by - ay, bz - az); w = (cx - bx, cy - by, cz - bz)
    n = (u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0])
    l = math.sqrt(sum(a * a for a in n)); n = tuple(a / l for a in n)
    m, k = mesh[mat], TEX[mat][1]
    base = len(m['v'])
    ax = max(range(3), key=lambda i: abs(n[i]))
    for idx, p in enumerate(pts):
        t = uv[idx] if uv else ((p[1], -p[2]) if ax == 0 else (p[0], -p[2]) if ax == 1 else (p[0], -p[1]))
        m['v'].append((*p, *n, t[0] / k, t[1] / k))
    m['i'] += [base, base + 1, base + 2, base, base + 2, base + 3]

def box(mat, x0, x1, y0, y1, z0, z1, solid=True, faces=None, skip=''):
    f = faces or {}
    P = {
        'x-': [(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)], 'x+': [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)],
        'y-': [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], 'y+': [(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)],
        'z-': [(x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0)], 'z+': [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)],
    }
    for k, pts in P.items():
        if k not in skip.split(): quad(f.get(k, mat), pts)
    if solid: solids.append((x0, x1, y0, y1, z0, z1))

def cyl(mat, x, y, r0, r1, z0, z1, n=14, cap=True):
    for i in range(n):
        a, b = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
        c = lambda t, r, z: (x + math.cos(t) * r, y + math.sin(t) * r, z)
        quad(mat, [c(a, r0, z0), c(b, r0, z0), c(b, r1, z1), c(a, r1, z1)])
        if cap: # degenerate quads would break the normals, so the lid is made of thin wedges
            quad(mat, [c(a, r1, z1), c(b, r1, z1), c(b, 0.002, z1), c(a, 0.002, z1)])
            quad(mat, [c(b, r0, z0), c(a, r0, z0), c(a, 0.002, z0), c(b, 0.002, z0)])

X, Y0, Y1, T, H = 7.0, -11.0, 4.5, 0.25, 3.6   # inner half width, inner front, inner back, wall thickness, ceiling
inside = lambda x, y: 'tile' if y > -0.5 else 'plaster'

# foundation + floor + porch
box('floor', -X - T, X + T, Y0 - T, Y1 + T, -1.5, 0.0, faces={'x-': 'stone', 'x+': 'stone', 'y-': 'stone', 'y+': 'stone'}, skip='z-')
box('stone', -X - T, X + T, Y0 - T - 1.5, Y0 - T, -1.5, 0.0, skip='z- y+')
# a gentle slope around the front of the porch, in case the ground is a little lower
for k in range(3): box('stone', -2.0, 2.0, -12.75 - 0.35 * (k + 1), -12.75 - 0.35 * k, -1.5, -0.14 * (k + 1), skip='z- y+')

def wall(axis, a0, a1, w0, w1, openings, out_face, in_face, inner_mat):
    """Wall along `axis` from a0 to a1, thickness w0..w1. openings: (start, end, bottom, top)"""
    def piece(s, e, b, t):
        if e - s < 1e-6 or t - b < 1e-6: return
        kw = dict(faces={in_face: inner_mat}, skip='z-' if b == 0 else '')
        if axis == 'x': box('plaster', s, e, w0, w1, b, t, **kw)
        else: box('plaster', w0, w1, s, e, b, t, **kw)
    at = a0
    for s, e, b, t in sorted(openings):
        piece(at, s, 0, H); piece(s, e, 0, b); piece(s, e, t, H); at = e
    piece(at, a1, 0, H)

DOOR = (-1.2, 1.2, 0.0, 2.5)
FRONT = [(-6.0, -2.2, 0.9, 2.5), DOOR, (2.2, 6.0, 0.9, 2.5)]
SIDE = [(-10.0, -7.2, 0.9, 2.5), (-6.0, -3.2, 0.9, 2.5)]
wall('x', -X - T, X + T, Y0 - T, Y0, FRONT, 'y-', 'y+', 'plaster')
wall('x', -X - T, X + T, Y1, Y1 + T, [], 'y+', 'y-', 'tile')
for sx, a, b, inn in ((-1, -X - T, -X, 'x+'), (1, X, X + T, 'x-')):
    wall('y', Y0, -0.5, a, b, SIDE, '', inn, 'plaster')
    wall('y', -0.5, Y1, a, b, [], '', inn, 'tile')

# roof and parapet
box('roof', -X - T, X + T, Y0 - T, Y1 + T, H, H + 0.25, faces={'z-': 'plaster', 'x-': 'green', 'x+': 'green', 'y-': 'green', 'y+': 'green'})
top = H + 0.25
for b in ((-X - T, X + T, Y0 - T, Y0), (-X - T, X + T, Y1, Y1 + T), (-X - T, -X, Y0, Y1), (X, X + T, Y0, Y1)): box('green', *b, top, top + 0.45, skip='z-')
box('dark', -4.12, 4.12, Y0 - T - 0.10, Y0 - T, 2.74, 4.86)     # backing of the big sign, whose face is drawn by world.lua
box('green', -4.12, 4.12, Y0 - T, Y0, top + 0.45, 4.86, skip='z-')

# window frames: bars are visible, the opening itself is solid so nobody climbs through
def window(axis, s, e, b, t, c):
    def bar(s0, s1, z0, z1, d=0.06):
        if axis == 'x': box('dark', s0, s1, c - d, c + d, z0, z1, solid=False)
        else: box('dark', c - d, c + d, s0, s1, z0, z1, solid=False)
    bar(s, e, b, b + 0.07, 0.16); bar(s, e, t - 0.07, t)
    n = 3
    for k in range(n + 1):
        p = s + (e - s) * k / n
        bar(max(s, p - 0.035), min(e, p + 0.035), b + 0.07, t - 0.07)
    solids.append((s, e, c - 0.03, c + 0.03, b, t) if axis == 'x' else (c - 0.03, c + 0.03, s, e, b, t))
for s, e, b, t in FRONT:
    if b > 0: window('x', s, e, b, t, Y0 - T / 2)
for s, e, b, t in SIDE:
    window('y', s, e, b, t, -X - T / 2); window('y', s, e, b, t, X + T / 2)
# door frame
for x in (-1.2, 1.12): box('wood', x, x + 0.08, Y0 - T - 0.05, Y0 + 0.05, 0, 2.5, solid=False)
box('wood', -1.2, 1.2, Y0 - T - 0.05, Y0 + 0.05, 2.42, 2.5, solid=False)

# awnings above the front windows and planters under them
for s, e in ((-6.2, -2.0), (2.0, 6.2)):
    y0, y1, z0, z1 = Y0 - T - 1.0, Y0 - T - 0.1, 2.38, 2.72
    a = [(s, y0, z0), (e, y0, z0), (e, y1, z1), (s, y1, z1)]
    uv = [(s, 1), (e, 1), (e, 0), (s, 0)]
    quad('awning', a, uv); quad('awning', a[::-1], uv[::-1])
    f = [(s, y0, z0 - 0.2), (e, y0, z0 - 0.2), (e, y0, z0), (s, y0, z0)]
    quad('awning', f, uv); quad('awning', f[::-1], uv[::-1])
    box('wood', s + 0.2, e - 0.2, Y0 - T - 0.5, Y0 - T - 0.05, 0, 0.5, skip='z-')
    box('leaves', s + 0.25, e - 0.25, Y0 - T - 0.46, Y0 - T - 0.09, 0.5, 0.82, solid=False, skip='z-')

# green wainscot in the dining room
def panel(*b): box('green', *b, solid=False)
for s, e in ((-X, -1.2), (1.2, X)): panel(s, e, Y0, Y0 + 0.03, 0, 0.88)
panel(-X, -X + 0.03, Y0, -0.5, 0, 0.88); panel(X - 0.03, X, Y0, -0.5, 0, 0.88)

# service counter: the staff walks around it on the left side
box('wood', -4.2, X, -0.38, 0.38, 0, 0.89, faces={'y+': 'metal'}, skip='z-')
box('metal', -4.28, X, -0.45, 0.45, 0.89, 0.95)
# bulkhead above the counter, carries the order board
box('green', -4.2, X, -0.1, 0.1, 2.35, H, skip='z+')

# kitchen: two work tables and two fryers at the exact station positions
for x in (-3.9, 1.3):
    box('metal', x - 0.95, x + 0.95, 2.95, 3.75, 0.84, 0.90)
    for lx in (x - 0.92, x + 0.86):
        for ly in (2.98, 3.66): box('metal', lx, lx + 0.06, ly, ly + 0.06, 0, 0.84, solid=False, skip='z- z+')
    box('metal', x - 0.88, x + 0.88, 3.0, 3.7, 0.22, 0.26, solid=False)
    solids.append((x - 0.95, x + 0.95, 2.95, 3.75, 0, 0.84))
for x in (-1.3, 3.9):
    box('metal', x - 0.5, x + 0.5, 2.95, 3.75, 0, 0.80, skip='z-')
    for b in ((x - 0.5, x + 0.5, 2.95, 3.03), (x - 0.5, x + 0.5, 3.55, 3.75), (x - 0.5, x - 0.42, 3.03, 3.55), (x + 0.42, x + 0.5, 3.03, 3.55)): box('metal', *b, 0.80, 0.92, skip='z-')
    box('oil', x - 0.42, x + 0.42, 3.03, 3.55, 0.80, 0.86, solid=False, skip='z- x- x+ y- y+')
    box('dark', x - 0.4, x + 0.4, 2.93, 2.95, 0.55, 0.70, solid=False)
    box('metal', x - 0.5, x + 0.5, 3.70, 3.75, 0.92, 1.25)
    # extractor hood
    box('metal', x - 0.65, x + 0.65, 2.9, 4.0, 2.3, 2.5)
    box('metal', x - 0.25, x + 0.25, 3.6, 4.0, 2.5, H, solid=False, skip='z- z+')
# shelf with jars along the back wall
box('wood', -4.9, -2.9, 4.2, Y1, 1.75, 1.80, solid=False)
for k in range(7): cyl(('awning', 'leaves', 'oil')[k % 3], -4.7 + k * 0.27, 4.36, 0.09, 0.09, 1.80, 2.05)

# lamps
LAMPS = [(x, y) for y in (-9.0, -5.0) for x in (-3.85, 3.85)]
for x, y in LAMPS:
    cyl('dark', x, y, 0.015, 0.015, 2.75, H, 6, cap=False)
    cyl('green', x, y, 0.32, 0.10, 2.50, 2.75)
    cyl('lamp', x, y, 0.20, 0.20, 2.46, 2.50)
for x in (-2.6, 2.6): box('lamp', x - 0.9, x + 0.9, 1.5, 1.8, H - 0.06, H, solid=False, skip='z+')

# ------------------------------------------------------------------ output
mesh = {k: m for k, m in mesh.items() if m['i']}
allv = [v for m in mesh.values() for v in m['v']]
lo = [min(v[i] for v in allv) for i in range(3)]; hi = [max(v[i] for v in allv) for i in range(3)]
cen = [(a + b) / 2 for a, b in zip(lo, hi)]; rad = math.dist(lo, hi) / 2
v3 = lambda tag, p: f'<{tag} x="{p[0]:.5f}" y="{p[1]:.5f}" z="{p[2]:.5f}" />'
v4 = lambda tag, p: f'<{tag} x="{p[0]:.5f}" y="{p[1]:.5f}" z="{p[2]:.5f}" w="0" />'
val = lambda tag, v: f'<{tag} value="{v}" />'
vec = lambda n, x, y=0, z=0, w=0: f'<Item name="{n}" type="Vector" x="{x}" y="{y}" z="{z}" w="{w}" />'

texx, shad, geo = '', '', ''
for i, (k, m) in enumerate(mesh.items()):
    tn = f'pix_falafel_{k}'
    TEX[k][0].save(OUT / f'{k}.png')
    mips = dds(TEX[k][0], OUT / f'{tn}.dds')
    texx += f'<Item><Name>{tn}</Name>{val("Unk32", 128)}<Usage>DIFFUSE</Usage><UsageFlags>NOT_HALF</UsageFlags>{val("ExtraFlags", 0)}{val("Width", S)}{val("Height", S)}{val("MipLevels", mips)}<Format>D3DFMT_DXT1</Format><FileName>{tn}.dds</FileName></Item>'
    sh = 'emissive' if k == 'lamp' else 'default'
    par = f'<Item name="DiffuseSampler" type="Texture"><Name>{tn}</Name></Item>' + vec('matMaterialColorScale', 1, 0, 0, 1) + vec('HardAlphaBlend', 0) + vec('useTessellation', 0)
    par += (vec('emissiveMultiplier', 2) if k == 'lamp' else vec('wetnessMultiplier', 0)) + vec('globalAnimUV1', 0, 1) + vec('globalAnimUV0', 1)
    shad += f'<Item><Name>{sh}</Name><FileName>{sh}.sps</FileName>{val("RenderBucket", 0)}<Parameters>{par}</Parameters></Item>'
    a = [min(v[j] for v in m['v']) for j in range(3)]; b = [max(v[j] for v in m['v']) for j in range(3)]
    assert len(m['v']) < 65536
    rows = '\n'.join(f'{v[0]:.5f} {v[1]:.5f} {v[2]:.5f} {v[3]:.4f} {v[4]:.4f} {v[5]:.4f} 255 255 255 255 {v[6]:.5f} {v[7]:.5f}' for v in m['v'])
    geo += f'<Item>{val("ShaderIndex", i)}{v4("BoundingBoxMin", a)}{v4("BoundingBoxMax", b)}<VertexBuffer>{val("Flags", 0)}<Layout type="GTAV1"><Position /><Normal /><Colour0 /><TexCoord0 /></Layout><Data>\n{rows}\n</Data></VertexBuffer><IndexBuffer><Data>{" ".join(map(str, m["i"]))}</Data></IndexBuffer></Item>'

def bound(tag_type, a, b, extra, inertia):
    c = [(p + q) / 2 for p, q in zip(a, b)]; vol = math.prod(q - p for p, q in zip(a, b))
    return (f'{v3("BoxMin", a)}{v3("BoxMax", b)}{v3("BoxCenter", c)}{v3("SphereCenter", c)}{val("SphereRadius", f"{math.dist(a, b) / 2:.5f}")}'
            f'{val("Margin", 0.01 if tag_type == "Box" else 0.0)}{val("Volume", f"{vol:.5f}")}{v3("Inertia", inertia)}{val("MaterialIndex", 1)}{val("MaterialColourIndex", 0)}'
            f'{val("ProceduralID", 0)}{val("RoomID", 0)}{val("PedDensity", 0)}{val("UnkFlags", 0)}{val("PolyFlags", 0)}{val("UnkType", 1)}{extra}')
F1 = 'MAP_WEAPON, MAP_DYNAMIC, MAP_ANIMAL, MAP_COVER, MAP_VEHICLE'
F2 = 'VEHICLE_NOT_BVH, VEHICLE_BVH, PED, RAGDOLL, ANIMAL, ANIMAL_RAGDOLL, OBJECT, PLANT, PROJECTILE, EXPLOSION, FORKLIFT_FORKS, TEST_WEAPON, TEST_CAMERA, TEST_AI, TEST_SCRIPT, TEST_VEHICLE_WHEEL, GLASS'
kids = ''
for x0, x1, y0, y1, z0, z1 in solids:
    h = [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2]; c = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]
    tr = f'<CompositeTransform>1 0 0 0\n0 1 0 0\n0 0 1 0\n{c[0]:.5f} {c[1]:.5f} {c[2]:.5f} 1</CompositeTransform><CompositeFlags1>{F1}</CompositeFlags1><CompositeFlags2>{F2}</CompositeFlags2>'
    inertia = [(h[1] ** 2 + h[2] ** 2) / 3, (h[0] ** 2 + h[2] ** 2) / 3, (h[0] ** 2 + h[1] ** 2) / 3]
    kids += f'<Item type="Box">{bound("Box", [-v for v in h], h, tr, inertia)}</Item>'
sl = [min(s[i] for s in solids) for i in (0, 2, 4)]; sh_ = [max(s[i] for s in solids) for i in (1, 3, 5)]
bounds = f'<Bounds type="Composite">{bound("Composite", sl, sh_, "", [1, 1, 1])}<Children>{kids}</Children></Bounds>'

xml = (f'<?xml version="1.0" encoding="UTF-8"?>\n<Drawable><Name>{NAME}.#dr</Name>{v3("BoundingSphereCenter", cen)}{val("BoundingSphereRadius", f"{rad:.5f}")}{v3("BoundingBoxMin", lo)}{v3("BoundingBoxMax", hi)}'
       + ''.join(val(f'LodDist{n}', 9998) for n in ('High', 'Med', 'Low', 'Vlow')) + val('FlagsHigh', 1) + ''.join(val(f'Flags{n}', 0) for n in ('Med', 'Low', 'Vlow'))
       + f'<ShaderGroup>{val("Unknown30", 0)}<TextureDictionary>{texx}</TextureDictionary><Shaders>{shad}</Shaders></ShaderGroup>'
       + f'<DrawableModelsHigh><Item>{val("RenderMask", 255)}{val("Flags", 0)}{val("HasSkin", 0)}{val("BoneIndex", 0)}{val("Unknown1", 0)}<Geometries>{geo}</Geometries></Item></DrawableModelsHigh>{bounds}</Drawable>')
(OUT / f'{NAME}.ydr.xml').write_text(xml)
(OUT / 'mesh.json').write_text(json.dumps({'mesh': mesh, 'solids': solids, 'lamps': LAMPS}))
print(len(allv), 'vertices,', sum(len(m['i']) for m in mesh.values()) // 3, 'triangles,', len(solids), 'collision boxes; bounds', lo, hi)
