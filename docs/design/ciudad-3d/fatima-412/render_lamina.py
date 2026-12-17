"""#412 · Láminas antes/después de la Parroquia de Fátima, con la misma cámara y escala.

Rasterizador en Python (numpy + Pillow) para no depender del navegador ni de node_modules:
lee los dos .glb sin compresión, la huella 5795, las calles y el relieve (centro-terreno), y escribe PNG
en esta carpeta. Como la app, asienta cada modelo en la esquina más baja de la huella.
También mide cuántos m² de cada modelo caen fuera de la huella (planta a 10 cm).
Uso: python3 docs/design/ciudad-3d/fatima-412/render_lamina.py
PROTO: luz aproximada a la de la app; sin edificios vecinos ni árboles.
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
            tris.append((pos[t].astype(float), hex_rgb(COLORES.get(mat, "#999999")), "modelo"))
    return tris, len(b)


class Relieve:
    """centro-terreno: uint16 LE, filas de norte a sur, valor = (h - 2000) * 10; muestreo bilineal."""

    def __init__(self):
        self.meta = json.loads((REPO / "public/data/centro-terreno.json").read_text())
        self.v = np.frombuffer((REPO / "public/data/centro-terreno.bin").read_bytes(), "<u2").reshape(self.meta["rows"], self.meta["cols"])
        self.base = 0.0
        self.base = min(self.local(x, z) for x, z in huella())

    def local(self, x, z):
        ox = (POS[1] - ORIGIN[1]) * M_LNG
        oz = -(POS[0] - ORIGIN[0]) * M_LAT
        lat = ORIGIN[0] - (z + oz) / M_LAT
        lng = ORIGIN[1] + (x + ox) / M_LNG
        W, S, E, N = self.meta["bbox"]
        fx = (lng - W) / (E - W) * (self.meta["cols"] - 1)
        fy = (N - lat) / (N - S) * (self.meta["rows"] - 1)
        x0, y0 = int(math.floor(fx)), int(math.floor(fy))
        tx, ty = fx - x0, fy - y0
        g = lambda i, j: 2000 + self.v[j, i] / 10.0
        h = g(x0, y0) * (1 - tx) * (1 - ty) + g(x0 + 1, y0) * tx * (1 - ty) + g(x0, y0 + 1) * (1 - tx) * ty + g(x0 + 1, y0 + 1) * tx * ty
        return h - self.base

    def malla(self, radio=110, paso=4):
        """Triángulos del suelo alrededor de la iglesia."""
        ks = np.arange(-radio, radio + 0.1, paso)
        alt = np.array([[self.local(x, z) for x in ks] for z in ks])
        col = hex_rgb("#E9E3D8")
        tris = []
        for j in range(len(ks) - 1):
            for i in range(len(ks) - 1):
                a = np.array([ks[i], alt[j, i], ks[j]])
                b = np.array([ks[i + 1], alt[j, i + 1], ks[j]])
                c = np.array([ks[i + 1], alt[j + 1, i + 1], ks[j + 1]])
                d = np.array([ks[i], alt[j + 1, i], ks[j + 1]])
                tris += [(np.array([a, b, c]), col, "suelo"), (np.array([a, c, d]), col, "suelo")]
        return tris

    def cinta(self, linea, ancho, alto, col, tipo, paso=3.0):
        """Cinta de `ancho` m sobre el relieve siguiendo una polilínea (x, z)."""
        tris = []
        for (x0, z0), (x1, z1) in zip(linea[:-1], linea[1:]):
            largo = math.hypot(x1 - x0, z1 - z0)
            if largo < 1e-6:
                continue
            nx, nz = -(z1 - z0) / largo * ancho / 2, (x1 - x0) / largo * ancho / 2
            n = max(1, int(largo / paso))
            for k in range(n):
                t0, t1 = k / n, (k + 1) / n
                pa = (x0 + (x1 - x0) * t0, z0 + (z1 - z0) * t0)
                pb = (x0 + (x1 - x0) * t1, z0 + (z1 - z0) * t1)
                q = [(pa[0] - nx, pa[1] - nz), (pb[0] - nx, pb[1] - nz), (pb[0] + nx, pb[1] + nz), (pa[0] + nx, pa[1] + nz)]
                v = np.array([[x, self.local(x, z) + alto, z] for x, z in q])
                tris += [(v[[0, 1, 2]], col, tipo), (v[[0, 2, 3]], col, tipo)]
        return tris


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


def render(tris, cam, escena, linea_huella, etiqueta=None):
    """escena: triángulos del suelo, las calles y la huella sobre el relieve."""
    W, H = cam.w, cam.h
    img = np.zeros((H, W, 3))
    if cam.orto:
        img[:] = hex_rgb("#EFEAE2")
    else:  # cielo, y suelo lejano bajo el horizonte
        g = np.linspace(0, 1, H)[:, None]
        img[:] = (hex_rgb("#CFE0EE") * (1 - g) + hex_rgb("#F3EFE8") * g)[:, None, :] * np.ones((1, W, 1))
    pil = Image.fromarray(img.astype(np.uint8))
    dr = ImageDraw.Draw(pil)
    if not cam.orto:
        d = np.array([cam.f[0], 0.0, cam.f[2]])
        d /= np.linalg.norm(d)
        yh = H / 2 - cam.foc * (d @ cam.u) / (d @ cam.f)
        dr.rectangle([0, max(0, yh), W, H], fill="#E9E3D8")
    img = np.asarray(pil, float).copy()
    zbuf = np.full((H, W), np.inf)
    for tri, col, tipo in list(escena) + list(tris):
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
        if tipo == "modelo":
            s = 0.58 + 0.42 * max(0.0, float(n @ LUZ))
        elif tipo == "suelo":
            s = 0.86 + 0.14 * max(0.0, float(n @ LUZ))
        else:  # calles y huella: color plano
            s = 1.0
        c = np.clip(col * s, 0, 255)
        p = cam.proyecta(tri)
        if not cam.orto and (p[:, 2] < 1).any():
            continue
        if cam.orto and tipo != "modelo":
            p = p.copy()
            p[:, 2] += {"suelo": 2, "calle": 1, "huella": 0.5}[tipo] * 1000  # en planta, el modelo siempre encima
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
        sesgo = {"modelo": 0.0, "suelo": 0.0, "calle": 0.02, "huella": 0.05}[tipo]
        if not cam.orto:  # las cintas ganan al suelo de abajo sin tapar al modelo
            z = z * (1 - sesgo * 0.01)
        m = dentro & (z < sub - 1e-3)
        sub[m] = z[m]
        img[y0 : y1 + 1, x0 : x1 + 1][m] = c
    out = Image.fromarray(img.astype(np.uint8))
    if cam.orto:  # en planta la huella va encima, para ver si la maqueta se sale
        hp = cam.proyecta(np.array([(x, 0, z) for x, z in linea_huella + linea_huella[:1]]))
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


def fuera_de_huella(tris, hu, res=0.1, radio=40):
    """m² de la planta del modelo que caen fuera de la huella, rasterizando a `res` m.
    El borde de la huella se dibuja con 3 px (unos 15 cm de tolerancia a cada lado) para no contar
    como fuera lo que va justo sobre la línea, como los muros y los vanos pegados a ellos."""
    n = int(2 * radio / res)
    a_px = lambda x, z: ((x + radio) / res, (z + radio) / res)
    modelo = Image.new("1", (n, n), 0)
    dm = ImageDraw.Draw(modelo)
    for tri, _, _ in tris:
        dm.polygon([a_px(p[0], p[2]) for p in tri], fill=1)
    foot = Image.new("1", (n, n), 0)
    df = ImageDraw.Draw(foot)
    df.polygon([a_px(x, z) for x, z in hu], fill=1)
    df.line([a_px(x, z) for x, z in hu + hu[:1]], fill=1, width=3)
    m, f = np.asarray(modelo, bool), np.asarray(foot, bool)
    return round(float((m & ~f).sum()) * res * res, 1)


def main():
    antes, b_antes = leer_glb(REPO / "public/models/monumentos/parroquia-fatima.glb")
    despues, b_desp = leer_glb(AQUI / "propuesta.glb")
    hu, red = huella(), calles()
    rel = Relieve()
    escena = rel.malla()
    for c, linea in red:
        ancho = ANCHO_CALLE.get(c, 3)
        escena += rel.cinta(linea, 0.7 * ancho, 0.15, hex_rgb("#CFC6B8" if ancho > 3 else "#DDD5C9"), "calle")
    escena += rel.cinta(hu + hu[:1], 0.45, 0.3, hex_rgb("#D32F2F"), "huella", paso=1.5)
    vistas = {
        # Portada al oriente: cámara al oriente, mirando al poniente, casi a la altura de la calle.
        "frontal": dict(w=560, h=480, heading=270, tilt=84, rng=95, objetivo=(0, 22, 0), fov=45),
        # Como la foto desde La Bufa: cámara al noreste, mirando al suroeste.
        "oblicua": dict(w=560, h=480, heading=225, tilt=66, rng=135, objetivo=(0, 20, 0), fov=45),
    }
    for nombre, v in vistas.items():
        a = render(antes, Camara(**v), escena, hu, "Antes (app hoy)")
        b = render(despues, Camara(**v), escena, hu, "Propuesta")
        par(a, b, f"Parroquia de Fátima · {nombre} · misma cámara (rumbo {v['heading']}°) · relieve real").save(AQUI / f"fatima-412-{nombre}.png")
    cam = dict(w=560, h=460, orto=70, objetivo=(0, 0, 0))
    a = plano_extra(render(antes, Camara(**cam), escena, hu, "Antes · planta"), Camara(**cam))
    b = plano_extra(render(despues, Camara(**cam), escena, hu, "Propuesta · planta"), Camara(**cam))
    par(a, b, "Planta · huella 5795 en rojo · calles de Overture/OSM").save(AQUI / "fatima-412-planta.png")
    # Móvil a 390 px: cámara compacta de la app (range 320 · 0.68 = 218 m, inclinación 68, FOV vertical 35
    # como threeOsmEngine) con el rumbo de hoy y con el rumbo sugerido para ver la portada.
    movil = []
    for tris, rumbo, txt in ((antes, 135, "Antes · rumbo 135"), (despues, 135, "Propuesta · 135"), (despues, 240, "Propuesta · 240")):
        movil.append(render(tris, Camara(w=390, h=520, heading=rumbo, tilt=68, rng=218, objetivo=(0, 0, 0), fov=35), escena, hu, txt))
    out = Image.new("RGB", (390 * 3 + 24, 520 + 34), (255, 255, 255))
    ImageDraw.Draw(out).text((8, 8), "Móvil 390 px · cámara de la app (218 m, inclinación 68°, FOV 35°)", fill=(40, 34, 30), font=fuente(17))
    for i, im in enumerate(movil):
        out.paste(im, (i * 402, 34))
    out.save(AQUI / "fatima-412-movil-390.png")
    fuera = {"antes": fuera_de_huella(antes, hu), "propuesta": fuera_de_huella(despues, hu)}
    print({
        "antes": {"bytes": b_antes, "triangulos": len(antes), "m2_fuera_de_huella": fuera["antes"]},
        "propuesta": {"bytes": b_desp, "triangulos": len(despues), "m2_fuera_de_huella": fuera["propuesta"]},
    })


if __name__ == "__main__":
    main()
