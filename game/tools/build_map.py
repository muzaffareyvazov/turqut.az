#!/usr/bin/env python3
"""Yevlaxın açıq xəritə məlumatından (Overture Maps / OpenStreetMap) game/map.js yaradır.

Lazım olan paketlər: pyarrow, shapely
  python game/tools/build_map.py [keş qovluğu]

Real olan: küçələr, adları, bina konturları, çay, dəmiryolu, parklar.
Təxmini olan: əksər binaların hündürlüyü, hasarlar, ağaclar, işıq dirəkləri.
"""
import json, math, os, random, sys
from pathlib import Path
import pyarrow.dataset as ds, pyarrow.fs as pafs, pyarrow.parquet as pq
from shapely import make_valid, set_precision, wkb
from shapely.affinity import affine_transform
from shapely.geometry import Point, Polygon, box
from shapely.ops import linemerge, substring, unary_union
from shapely.prepared import prep
from shapely.strtree import STRtree

RELEASE = "2026-12-16.0"
W, S, E, N = 47.112, 40.580, 47.200, 40.632
LON0, LAT0 = 47.1470, 40.6100
KX, KY = 111320 * math.cos(math.radians(LAT0)), 111050
CACHE = Path(sys.argv[1] if len(sys.argv) > 1 else "map_cache")
OUT = Path(__file__).resolve().parent.parent / "map.js"
random.seed(66)

WIDTH = dict(trunk=13, primary=12, secondary=11, tertiary=9, unclassified=6.5, residential=6.5,
             living_street=6, service=4.5, track=3.5, unknown=5)
MAIN = ("trunk", "primary", "secondary", "tertiary")
DIRT = ("track",)


def load(theme, typ):
    path = CACHE / f"{typ}.parquet"
    if not path.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        fs = pafs.S3FileSystem(anonymous=True, region="us-west-2", proxy_options=os.environ.get("HTTPS_PROXY"),
                               tls_ca_file_path=os.environ.get("SSL_CERT_FILE", ""))
        d = ds.dataset(f"overturemaps-us-west-2/release/{RELEASE}/theme={theme}/type={typ}/", filesystem=fs, format="parquet")
        f = ds.field
        pq.write_table(d.to_table(filter=(f("bbox", "xmin") < E) & (f("bbox", "xmax") > W) &
                                         (f("bbox", "ymin") < N) & (f("bbox", "ymax") > S)), path)
    return pq.read_table(path).to_pylist()


def geom(r):
    return affine_transform(wkb.loads(r["geometry"]), [KX, 0, 0, KY, -LON0 * KX, -LAT0 * KY])


def name(r):
    return (r["names"] or {}).get("primary") or ""


def parts(g, kind):
    if g.is_empty:
        return []
    if hasattr(g, "geoms"):
        return [q for p in g.geoms for q in parts(p, kind)]
    return [g] if g.geom_type == kind else []


def polys(rows):
    return unary_union([p for r in rows for p in parts(make_valid(geom(r)).intersection(AREA), "Polygon")])


def enc(coords):
    """Desimetr tam ədədləri: birinci nöqtə mütləq, qalanları fərq."""
    out, px, py = [], 0, 0
    for x, y in coords:
        x, y = round(x * 10), round(y * 10)
        out += [x - px, y - py]
        px, py = x, y
    return out


AREA = box((W - LON0) * KX, (S - LAT0) * KY, (E - LON0) * KX, (N - LAT0) * KY)

# --- yollar
roads, rails = [], []
for r in load("transportation", "segment"):
    for ln in parts(geom(r).intersection(AREA), "LineString"):
        if ln.length < 1:
            continue
        ln = ln.simplify(0.15)
        if r["subtype"] == "rail":
            rails.append(ln)
        elif r["class"] in WIDTH:
            roads.append(dict(n=name(r), c=r["class"], w=WIDTH[r["class"]], g=ln,
                              b=any("is_bridge" in f["values"] for f in (r["road_flags"] or []))))
print("yol", len(roads), "rels", len(rails))
paved = unary_union([r["g"].buffer(r["w"] / 2, quad_segs=4) for r in roads if r["c"] not in DIRT]).simplify(0.1)
paved = paved.buffer(2.5, quad_segs=3).buffer(-2.5, quad_segs=3)  # döngələrdə yumru künclər
dirt = unary_union([r["g"].buffer(r["w"] / 2, quad_segs=2) for r in roads if r["c"] in DIRT]).difference(paved)
alltar = unary_union([paved, dirt])
water = polys([r for r in load("base", "water") if r["class"] not in ("canal", "ditch")])

# --- binalar
builds = []
near_road = prep(alltar.buffer(0.3))
keepout = alltar.buffer(0.8)
for r in load("buildings", "building"):
    for p in parts(geom(r), "Polygon"):
        if p.area < 14 or not AREA.contains(p):
            continue
        p = Polygon(p.exterior).simplify(0.5)
        if near_road.intersects(p):
            ps = parts(p.difference(keepout), "Polygon")
            if not ps:
                continue
            q = max(ps, key=lambda z: z.area)
            if q.area < 0.6 * p.area or q.area < 14:
                continue
            p = Polygon(q.exterior).simplify(0.6)
        a, c, fl = p.area, r["class"], r["num_floors"]
        if fl and fl >= 3 or c == "apartments":
            kind, h = 1, 3.0 * (fl or 5) + 0.8
        elif c in ("school", "hospital", "kindergarten"):
            kind, h = 1, 3.3 * (fl or (3 if c == "school" else 2)) + 0.6
        elif c in ("industrial", "manufacture", "garages", "cowshed") or a > 700:
            kind, h = 2, (3.2 if c == "garages" else 6.5)
        else:
            kind, h = 0, (3.1 * fl + 0.3 if fl else 2.7 if a < 40 else 3.4 if a < 170 or random.random() < .7 else 6.4)
        if not p.exterior.is_ccw:
            p = Polygon(list(p.exterior.coords)[::-1])
        builds.append((kind, h, p))
print("bina", len(builds))
btree = STRtree([b[2] for b in builds])

# --- hasarlar: həyət evləri olan küçələrin kənarı
houses = STRtree([b[2] for b in builds if b[0] == 0])
rail_clear = unary_union([g.buffer(5) for g in rails])
cut = unary_union([r["g"].buffer(r["w"] / 2 + 1.3, quad_segs=2) for r in roads] + [rail_clear, water] +
                  [b[2].buffer(0.2) for b in builds])
raw = []
for r in roads:
    if r["c"] not in ("living_street", "residential"):
        continue
    for side in (1, -1):
        for ln in parts(r["g"].offset_curve(side * (r["w"] / 2 + 1.5)), "LineString"):
            n = max(1, round(ln.length / 12))
            for i in range(n):
                s = substring(ln, i / n, (i + 1) / n, normalized=True)
                if s.geom_type == "LineString" and len(houses.query(s.centroid.buffer(16), predicate="intersects")):
                    raw.append(s)
fences = [f.simplify(0.3) for f in parts(linemerge(parts(unary_union(raw).difference(cut), "LineString")), "LineString")
          if f.length > 3]
print("hasar", len(fences), round(sum(f.length for f in fences)), "m")

# --- nişanlama: əsas yolların ox xətti, qovşaqlarda kəsilir
deg = {}
for r in roads:
    if r["c"] == "track":
        continue
    cs = [tuple(round(v, 1) for v in c) for c in r["g"].coords]
    for i, c in enumerate(cs):
        d = deg.setdefault(c, [0, 0, 0])
        k = 1 if i in (0, len(cs) - 1) else 2
        d[0] += k
        if r["c"] in MAIN:
            d[1] += k
            d[2] = max(d[2], r["w"])
junc = unary_union([Point(c).buffer(d[2] / 2 + 5 if d[1] >= 3 else 5) for c, d in deg.items() if d[0] >= 3 and d[1]])
ctree = STRtree([Point(c) for c, d in deg.items() if d[1] >= 3])
marks, zebras = [], []
for r in roads:
    if r["c"] not in MAIN:
        continue
    for ln in parts(r["g"].difference(junc), "LineString"):
        if ln.length < 4:
            continue
        marks.append((r["w"], ln))
        for a, b in ((0, 2), (ln.length, ln.length - 2)):
            p, q = ln.interpolate(a), ln.interpolate(b)
            if len(ctree.query(p.buffer(r["w"] / 2 + 6), predicate="intersects")) and abs(p.x) < 2200 and abs(p.y) < 1100:
                zebras.append((p.x, p.y, math.atan2(q.y - p.y, q.x - p.x), r["w"]))

# --- səki, park, ağac, dirək
mainwalk = unary_union([r["g"].buffer(r["w"] / 2 + 2.6, quad_segs=3) for r in roads
                        if r["c"] in ("secondary", "tertiary") or (r["c"] == "trunk" and ("Əli" in r["n"] or "Nizami" in r["n"]))])
walk = mainwalk.difference(alltar).difference(water)
green, fields, wood = [], [], []
for r in load("base", "land_use"):
    g = polys([r])
    if g.is_empty:
        continue
    if r["class"] in ("park", "grass", "pitch", "stadium"):
        green.append(g)
        if r["class"] == "park":
            wood.append((g, 130))
    elif r["class"] in ("farmland", "orchard", "allotments"):
        fields.append(g)
        if r["class"] == "orchard":
            wood.append((g, 180))
for r in load("base", "land"):
    if r["class"] in ("wood", "forest"):
        g = polys([r])
        if not g.is_empty:
            green.append(g)
            wood.append((g, 160))
no_tree = prep(unary_union([alltar.buffer(1.2), water, rail_clear]))
townwalk = prep(mainwalk)
trees, lamps = [], []


def free(p):
    return not no_tree.intersects(p) and not len(btree.query(p.buffer(1.4), predicate="intersects"))


for g, per in wood:
    x0, y0, x1, y1 = g.bounds
    pg = prep(g)
    for _ in range(min(900, int(g.area / per))):
        p = Point(random.uniform(x0, x1), random.uniform(y0, y1))
        if pg.contains(p) and free(p):
            trees.append((p.x, p.y))
for r in roads:
    if r["c"] not in MAIN or r["g"].length < 12:
        continue
    town = townwalk.intersects(r["g"].centroid)
    for side in (1, -1):
        for ln in parts(r["g"].offset_curve(side * (r["w"] / 2 + 1.7)), "LineString"):
            d = 6.0
            while d < ln.length:
                p = ln.interpolate(d)
                if free(p):
                    if town and int(d / 11) % 3 == (0 if side > 0 else 1):
                        q = r["g"].interpolate(r["g"].project(p))
                        lamps.append((p.x, p.y, math.atan2(q.y - p.y, q.x - p.x)))
                    elif random.random() < (.8 if town else .3):
                        trees.append((p.x, p.y))
                d += 11
print("ağac", len(trees), "dirək", len(lamps), "keçid", len(zebras))


def cells(g, size=250):
    """Böyük çoxbucaqlıları xanalara bölür: [xarici, dəlik, ...]"""
    out, ps = [], parts(g, "Polygon")
    if not ps:
        return out
    x0, y0, x1, y1 = g.bounds
    t = STRtree(ps)
    for i in range(math.floor(x0 / size), math.floor(x1 / size) + 1):
        for j in range(math.floor(y0 / size), math.floor(y1 / size) + 1):
            c = box(i * size, j * size, (i + 1) * size, (j + 1) * size)
            for k in t.query(c, predicate="intersects"):
                for p in parts(set_precision(ps[k].intersection(c), 0.1), "Polygon"):
                    if p.area > 0.5:
                        out.append([enc(p.exterior.coords[:-1])] +
                                   [enc(h.coords[:-1]) for h in p.interiors if Polygon(h).area > .5])
    return out


PLACES = []


def place(label, lon, lat):
    PLACES.append([label, round((lon - LON0) * KX), round((lat - LAT0) * KY)])


place("Dəmiryol vağzalı", 47.149936, 40.619967)
place("Heydər Əliyev parkı", 47.14816, 40.61523)
place("İcra Hakimiyyəti", 47.1471135, 40.6124472)
place("Müəllimlər binası", 47.148265, 40.617620)
place("Musiqi məktəbi", 47.153041, 40.605253)
place("Yevlax Sahil", 47.168549, 40.597805)
LABELS = {"Yevlax Şəhər Stadionu": "Şəhər stadionu", "Avtovağzal Yevlax": "Avtovağzal", "Savalan Parkı": "Savalan parkı",
          "Uşaq Xəstəxanası Yevlax": "Uşaq xəstəxanası", "3 saylı məktəb Yevlax": "3 saylı məktəb"}
for r in load("base", "land_use") + load("base", "infrastructure"):
    if name(r) in LABELS:
        c = wkb.loads(r["geometry"]).centroid
        place(LABELS[name(r)], c.x, c.y)

data = dict(
    attribution="© OpenStreetMap contributors, Microsoft, Overture Maps Foundation (ODbL)",
    bounds=[round(v) for v in AREA.bounds],
    roads=[[r["n"], r["c"], r["w"], int(r["b"]), enc(r["g"].coords)] for r in roads],
    rails=[enc(g.coords) for g in rails],
    paved=cells(paved), dirt=cells(dirt), walk=cells(walk), water=cells(water),
    green=cells(unary_union(green)), fields=cells(unary_union(fields)),
    builds=[[k, round(h * 10), enc(p.exterior.coords[:-1])] for k, h, p in builds],
    fences=[enc(f.coords) for f in fences],
    marks=[[w, enc(g.coords)] for w, g in marks],
    zebras=[[round(x * 10), round(y * 10), round(a, 3), w] for x, y, a, w in zebras],
    trees=enc(trees), lamps=[[round(x * 10), round(y * 10), round(a, 2)] for x, y, a in lamps],
    places=PLACES)
OUT.write_text("// Avtomatik yaradılıb: game/tools/build_map.py. " + data["attribution"] + "\nwindow.YEVLAX = {\n" +
               ",\n".join(json.dumps(k) + ":" + json.dumps(v, ensure_ascii=False, separators=(",", ":"))
                          for k, v in data.items()) + "\n};\n", encoding="utf-8")
print(OUT, OUT.stat().st_size // 1024, "KB", {k: len(v) for k, v in data.items()}, PLACES)
