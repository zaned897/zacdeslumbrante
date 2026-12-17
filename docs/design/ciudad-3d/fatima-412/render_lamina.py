"""#412 · Láminas antes/después de la Parroquia de Fátima, con la misma cámara y escala.

Rasterizador plano en Python (numpy + Pillow) para no depender del navegador ni de node_modules:
lee los dos .glb sin compresión, la huella 5795 y las calles, y escribe PNG en esta carpeta.
Uso: python3 docs/design/ciudad-3d/fatima-412/render_lamina.py
PROTO: suelo plano en y = 0 (sin el relieve de la app), luz y cámara aproximadas a las de la app.
"""

import json
import math
import struct
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

AQUI = Path(__file__).resolve().parent
REPO = AQUI.parents[3]
POS = (22.770373, -102.57864)
ORIGIN = (22.7754, -102.5724)
M_LAT = 111320
M_LNG = 111320 * math.cos(math.radians(ORIGIN[0]))
COLORES = {"cantera": "#C98B78", "caliza": "#E7DCC9", "carbon": "#4A403A", "terracota": "#B5653E"}
SS = 2  # supermuestreo


def local(lat, lng):
    ox = (POS[1] - ORIGIN[1]) * M_LNG
    oz = -(POS[0] - ORIGIN[0]) * M_LAT
    return ((lng - ORIGIN[1]) * M_LNG - ox, -(lat - ORIGIN[0]) * M_LAT - oz)


def hex_rgb(h):
    return np.array([int(h[i : i + 2], 16) for i in (1, 3, 5)], dtype=float)


def leer_glb(ruta):
    b = Path(ruta).read_bytes()
    jlen = struct.unpack("<I", b[12:16])[0]
    g = json.loads(b[20 : 20 + jlen])
    binoff = 20 + jlen + 8
    tris = []
    for prim in g["meshes"][0]["primitives"]:
        mat = g["materials"][prim["material"]]["name"]
        pa = g["accessors"][prim["attributes"]["POSITION"]]
        ia = g["accessors"][prim["indices"]]
        pv = g["bufferViews"][pa["bufferView"]]
        iv = g["bufferViews"][ia["bufferView"]]
        pos = np.frombuffer(b, np.float32, pa["count"] * 3, binoff + pv["byteOffset"]).reshape(-1, 3)
        dt = np.uint16 if ia["componentType"] == 5123 else np.uint32
        idx = np.frombuffer(b, dt, ia["count"], binoff + iv["byteOffset"]).reshape(-1, 3)
        for t in idx:
            tris.append((pos[t].astype(float), hex_rgb(COLORES.get(mat, "#999999"))))
    return tris, len(b)


def huella():
    data = json.loads((REPO / "public/data/centro-edificios.json").read_text())
    return [local(lat, lng) for lng, lat in data["buildings"][5795]["p"]]


def calles(radio=140):
    data = json.loads((REPO / "public/data/centro-calles.json").read_text())
    out = []
    for r in data["roads"]:
        pts = [local(lat, lng) for lng, lat in r["p"]]
        if any(abs(x) < radio and abs(z) < radio for x, z in pts):
            out.append((r["c"], pts))
    return out


ANCHO_CALLE = {"primary": 12, "secondary": 10, "tertiary": 9, "residential": 7, "living_street": 6, "unclassified": 7}


class Camara:
    """Cámara de la app: heading (0 = norte), tilt desde la vertical, range al objetivo."""

    def __init__(self, w, h, heading=None, tilt=None, rng=None, objetivo=(0, 0, 0), fov=60, orto=None):
        self.w, self.h = w * SS, h * SS
        self.orto = orto
        if orto:  # planta: orto = metros de ancho
            self.esc = self.w / orto
            self.c = objetivo
            return
        hd, tl = math.radians(heading), math.radians(tilt)
        f = np.array([math.sin(hd) * math.sin(tl), -math.cos(tl), -math.cos(hd) * math.sin(tl)])
        self.eye = np.array(objetivo, float) - rng * f
        self.f = f / np.linalg.norm(f)
        up = np.array([0, 1.0, 0])
        self.r = np.cross(self.f, up)
        if np.linalg.norm(self.r) < 1e-6:
            self.r = np.array([1.0, 0, 0])
        self.r /= np.linalg.norm(self.r)
        self.u = np.cross(self.r, self.f)
        # fov horizontal si la imagen es apaisada, vertical si es vertical (como Cesium)
        lado = max(self.w, self.h)
        self.foc = (lado / 2) / math.tan(math.radians(fov) / 2)

    def proyecta(self, p):
        p = np.asarray(p, float)
        if self.orto:
            return np.stack([self.w / 2 + (p[..., 0] - self.c[0]) * self.esc, self.h / 2 + (p[..., 2] - self.c[2]) * self.esc, -p[..., 1]], -1)
        d = p - self.eye
        z = d @ self.f
        x = d @ self.r
        y = d @ self.u
        zs = np.maximum(z, 1e-3)
        return np.stack([self.w / 2 + self.foc * x / zs, self.h / 2 - self.foc * y / zs, z], -1)


LUZ = np.array([0.45, 0.8, 0.4])
LUZ = LUZ / np.linalg.norm(LUZ)


def render(tris, cam, linea_huella, red, etiqueta=None):
    W, H = cam.w, cam.h
    img = np.zeros((H, W, 3))
    # cielo y suelo
    if cam.orto:
        img[:] = hex_rgb("#EFEAE2")
    else:
        g = np.linspace(0, 1, H)[:, None]
        img[:] = (hex_rgb("#CFE0EE") * (1 - g) + hex_rgb("#F3EFE8") * g)[:, None, :] * np.ones((1, W, 1))
        # suelo: proyecta un gran plano
    pil = Image.fromarray(img.astype(np.uint8))
    dr = ImageDraw.Draw(pil)
    if not cam.orto:  # suelo bajo el horizonte
        d = np.array([cam.f[0], 0.0, cam.f[2]])
        d /= np.linalg.norm(d)
        yh = H / 2 - cam.foc * (d @ cam.u) / (d @ cam.f)
        dr.rectangle([0, max(0, yh), W, H], fill="#E9E3D8")
    for c, linea in red:
        pts = cam.proyecta(np.array([(x, 0, z) for x, z in linea]))
        ok = pts[:, 2] > 1 if not cam.orto else np.ones(len(pts), bool)
        for a, b, oa, ob in zip(pts[:-1], pts[1:], ok[:-1], ok[1:]):
            if oa and ob:
                ancho = ANCHO_CALLE.get(c, 3)
                px = 0.7 * ancho * (cam.esc if cam.orto else cam.foc / max(1, (a[2] + b[2]) / 2))
                dr.line([tuple(a[:2]), tuple(b[:2])], fill="#CFC6B8" if ancho > 3 else "#DDD5C9", width=max(1, int(px)))
    hp = cam.proyecta(np.array([(x, 0.05, z) for x, z in linea_huella + linea_huella[:1]]))
    if cam.orto or (hp[:, 2] > 0).all():
        dr.line([tuple(p[:2]) for p in hp], fill="#D32F2F", width=2 * SS)
    img = np.asarray(pil, float).copy()
    zbuf = np.full((H, W), np.inf)
    for tri, col in tris:
        n = np.cross(tri[1] - tri[0], tri[2] - tri[0])
        nn = np.linalg.norm(n)
        if nn < 1e-9:
            continue
        n /= nn
        if not cam.orto:
            if n @ (cam.eye - tri[0]) < 0:
                n = -n
        elif n[1] < 0:
            n = -n
        s = 0.58 + 0.42 * max(0.0, float(n @ LUZ))
        c = np.clip(col * s, 0, 255)
        p = cam.proyecta(tri)
        if not cam.orto and (p[:, 2] < 1).any():
            continue
        x0, x1 = int(max(0, np.floor(p[:, 0].min()))), int(min(W - 1, np.ceil(p[:, 0].max())))
        y0, y1 = int(max(0, np.floor(p[:, 1].min()))), int(min(H - 1, np.ceil(p[:, 1].max())))
        if x0 > x1 or y0 > y1:
            continue
        xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        (ax, ay, az), (bx, by, bz), (cx, cy, cz) = p
        den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(den) < 1e-9:
            continue
        l1 = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / den
        l2 = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / den
        l3 = 1 - l1 - l2
        dentro = (l1 >= -1e-4) & (l2 >= -1e-4) & (l3 >= -1e-4)
        if cam.orto:
            z = l1 * az + l2 * bz + l3 * cz
        else:  # profundidad con corrección de perspectiva
            z = 1 / (l1 / az + l2 / bz + l3 / cz)
        sub = zbuf[y0 : y1 + 1, x0 : x1 + 1]
        m = dentro & (z < sub - 1e-3)
        sub[m] = z[m]
        img[y0 : y1 + 1, x0 : x1 + 1][m] = c
    out = Image.fromarray(img.astype(np.uint8))
    if cam.orto:  # en planta la huella va encima, para ver si la maqueta se sale
        ImageDraw.Draw(out).line([tuple(p[:2]) for p in hp], fill="#D32F2F", width=2 * SS)
    out = out.resize((W // SS, H // SS), Image.LANCZOS)
    if etiqueta:
        d = ImageDraw.Draw(out)
        f = fuente(15)
        d.rectangle([0, 0, out.width, 24], fill=(255, 255, 255))
        d.text((8, 4), etiqueta, fill=(40, 34, 30), font=f)
    return out


def fuente(t):
    for ruta in ("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/dejavu/DejaVuSans.ttf"):
        if Path(ruta).exists():
            return ImageFont.truetype(ruta, t)
    return ImageFont.load_default()


def par(a, b, titulo):
    w, h = a.width + b.width + 12, a.height + 34
    out = Image.new("RGB", (w, h), (255, 255, 255))
    d = ImageDraw.Draw(out)
    d.text((8, 8), titulo, fill=(40, 34, 30), font=fuente(17))
    out.paste(a, (0, 34))
    out.paste(b, (a.width + 12, 34))
    return out


def plano_extra(img, cam):
    """Norte y escala de 10 m en la planta."""
    d = ImageDraw.Draw(img)
    s = cam.esc / SS
    x, y = img.width - 40, 50
    d.polygon([(x, y - 18), (x - 7, y + 4), (x + 7, y + 4)], fill=(40, 34, 30))
    d.text((x - 5, y + 6), "N", fill=(40, 34, 30), font=fuente(14))
    x0, y0 = 16, img.height - 20
    d.line([(x0, y0), (x0 + 10 * s, y0)], fill=(40, 34, 30), width=3)
    d.text((x0, y0 - 18), "10 m", fill=(40, 34, 30), font=fuente(13))
    return img


def main():
    antes, b_antes = leer_glb(REPO / "public/models/monumentos/parroquia-fatima.glb")
    despues, b_desp = leer_glb(AQUI / "propuesta.glb")
    hu, red = huella(), calles()
    vistas = {
        # Portada al oriente: cámara al oriente, mirando al poniente, casi a la altura de la calle.
        "frontal": dict(w=560, h=480, heading=270, tilt=84, rng=95, objetivo=(0, 22, 0), fov=45),
        # Como la foto desde La Bufa: cámara al noreste, mirando al suroeste.
        "oblicua": dict(w=560, h=480, heading=225, tilt=66, rng=135, objetivo=(0, 20, 0), fov=45),
    }
    for nombre, v in vistas.items():
        a = render(antes, Camara(**v), hu, red, "Antes (app hoy)")
        b = render(despues, Camara(**v), hu, red, "Propuesta")
        par(a, b, f"Parroquia de Fátima · {nombre} · misma cámara (rumbo {v['heading']}°)").save(AQUI / f"fatima-412-{nombre}.png")
    cam = dict(w=560, h=460, orto=70, objetivo=(0, 0, 0))
    a = plano_extra(render(antes, Camara(**cam), hu, red, "Antes · planta"), Camara(**cam))
    b = plano_extra(render(despues, Camara(**cam), hu, red, "Propuesta · planta"), Camara(**cam))
    par(a, b, "Planta · huella 5795 en rojo · calles de Overture/OSM").save(AQUI / "fatima-412-planta.png")
    # Móvil a 390 px: cámara compacta de la app (range 320 · 0.68 = 218 m, tilt 68) con el rumbo de hoy
    # y con el rumbo sugerido para ver la portada.
    movil = []
    for tris, rumbo, txt in ((antes, 135, "Antes · rumbo 135"), (despues, 135, "Propuesta · 135"), (despues, 240, "Propuesta · 240")):
        movil.append(render(tris, Camara(w=390, h=520, heading=rumbo, tilt=68, rng=218, objetivo=(0, 0, 0), fov=60), hu, red, txt))
    out = Image.new("RGB", (390 * 3 + 24, 520 + 34), (255, 255, 255))
    ImageDraw.Draw(out).text((8, 8), "Móvil 390 px · cámara de la app (218 m, inclinación 68°)", fill=(40, 34, 30), font=fuente(17))
    for i, im in enumerate(movil):
        out.paste(im, (i * 402, 34))
    out.save(AQUI / "fatima-412-movil-390.png")
    print({"antes": {"bytes": b_antes, "triangulos": len(antes)}, "propuesta": {"bytes": b_desp, "triangulos": len(despues)}})


if __name__ == "__main__":
    main()
