"""
Bangun semua data dashboard dari satu sumber: shopper_events_nov10_dec17 (ai_shopper_events_YYYY-MM-DD.parquet).

Pemakaian (dari root repo):
    python3 scripts/build_data.py ~/Downloads/shopper_events_nov10_dec17 [--only standing,mayora,daily,flow,people] [--dates 2026-11-28,...]

Definisi (semua baris data_source == "Measured", jam 08:00–22:00 WIB):
  - lewat    = visitor_id unik yang tercatat di rak (aksi apa pun)
  - browsing = visitor_id unik dengan aksi Browsing atau Take di rak itu
               (Take digabung ke Browsing: model "ambil produk" belum andal, jadi tidak ditampilkan terpisah)
  - glance   = visitor_id unik yang hanya Glance (melirik) di rak itu, tanpa Browsing/Take
  - lewat    = semua visitor_id unik yang tercatat di rak (termasuk Pass)
  - Pengunjung toko (store IN) = baris garis hitung "Door …" arah In.
  - Traffic aisle = visitor_id unik yang tercatat di rak mana pun pada aisle itu.
  - Alur belanja: urutan rak per visitor_id (kunjungan rak ≥3 dtk, rak sama berturut-turut digabung).

Keluaran:
  src/data/daily.json            traffic toko per jam + traffic aisle per tanggal (heatmap, tur, panel aisle)
  src/data/mayora-shelves.json   statistik rak Mayora per tanggal (geometri rak dipertahankan)
  src/data/shelf-benchmark.json  median rasio browsing/glance semua rak per tanggal
  public/standing/*.bin + meta.json
  public/flow/paths_*.bin.gz + meta.json
  public/people/tracks_<date>_<HH>.bin + _meta.json (hanya --people-dates)
"""
import sys, os, glob, json, struct, gzip, re, argparse, datetime as dt
from concurrent.futures import ProcessPoolExecutor
import numpy as np, pandas as pd, pyarrow.parquet as pq

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
S = 31.4465408805  # px denah per meter
W, H = 3750, 3368
DAYS_ID = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]
AGE = {"Adults": 0, "Seniors": 1, "Kids": 2, "Teens": 3}
COLS = ["event_time_wib", "visitor_id", "shelf_name", "action", "time_at_shelf_seconds", "position_x_meters",
        "position_y_meters", "gender", "age_group", "data_source", "counting_line", "counting_line_direction"]

GEO = json.load(open(f"{ROOT}/public/flow/shelves.json"))
SHELF_IDX = {f"{s['n']} [{s['k']}]" if s["k"] else s["n"]: i for i, s in enumerate(GEO["shelves"])}
SHELF_AISLE = {name: GEO["aisles"][GEO["shelves"][i]["a"]] for name, i in SHELF_IDX.items() if GEO["shelves"][i]["a"] >= 0}
MAYORA = json.load(open(f"{ROOT}/src/data/mayora-shelves.json"))
MAYORA_NAMES = {s["name"] for s in MAYORA["shelves"]}


def load(path):
    t = pq.read_table(path, columns=COLS).to_pandas()
    rows = len(t)
    meas = int((t.data_source == "Measured").sum())
    t = t[t.data_source == "Measured"]
    h = t.event_time_wib.dt.hour
    t = t[(h >= 8) & (h < 22)].copy()
    t["h"] = t.event_time_wib.dt.hour.astype(np.int16)
    t["ts"] = (t.event_time_wib - t.event_time_wib.dt.normalize()).dt.total_seconds()
    return t, rows, meas


# ---------------------------------------------------------------- daily (heatmap + store IN)
def daily(date, t, rows, meas):
    door = t[t.counting_line.fillna("").str.startswith("Door") & (t.counting_line_direction == "In")]
    hourly = np.bincount(door.h - 8, minlength=14)[:14]
    sh = t[t.shelf_name.notna()]
    sh = sh.assign(aisle=sh.shelf_name.map(SHELF_AISLE)).dropna(subset=["aisle"])
    aisles = sh.groupby("aisle").visitor_id.nunique()
    g = t.drop_duplicates("visitor_id")
    d = dt.date.fromisoformat(date)
    return {
        "date": date, "day": DAYS_ID[d.weekday()], "weekend": d.weekday() >= 4,  # Jumat–Minggu
        "storeIn": int(hourly.sum()), "hourly": [int(x) for x in hourly],
        "visitors": int(t.visitor_id.nunique()), "rows": rows, "measuredShare": round(meas / max(1, rows), 4),
        "aisles": {k: int(v) for k, v in aisles.items()},
        "female": round(float((g.gender == "Female").mean()), 4),
    }


# ---------------------------------------------------------------- rak Mayora + benchmark
def shelf_stats(t):
    s = t[t.shelf_name.notna()]
    l = s.groupby("shelf_name").visitor_id.nunique()
    st = s[s.action.isin(["Browsing", "Take"])]
    b = st.groupby("shelf_name").visitor_id.nunique().reindex(l.index, fill_value=0)
    seen = s[s.action.isin(["Glance", "Browsing", "Take"])].groupby("shelf_name").visitor_id.nunique().reindex(l.index, fill_value=0)
    a = seen - b  # glance saja
    dur = st.groupby("shelf_name").time_at_shelf_seconds.median()
    may = {}
    for n in MAYORA_NAMES:
        if n in l.index:
            dv = dur.get(n)
            may[n] = {"lewat": int(l[n]), "browsing": int(b[n]), "glance": int(a[n]),
                      "durasi": round(float(dv), 1) if dv is not None and dv == dv else None}
    ok = l >= 50
    r, ra = b[ok] / l[ok], a[ok] / l[ok]
    bench = {"shelves": int(ok.sum()), "lewat": int(l[ok].sum()), "browsing": int(b[ok].sum()), "glance": int(a[ok].sum()),
             "browseMedian": round(float(r.median()), 4), "browseP25": round(float(r.quantile(.25)), 4),
             "browseP75": round(float(r.quantile(.75)), 4), "glanceMedian": round(float(ra.median()), 4)}
    return may, bench


# ---------------------------------------------------------------- titik berdiri (STD1)
def standing(date, t, rows, meas, out):
    # 1 = Browsing (termasuk Take), 2 = Glance; per orang per sel, Browsing menang
    s = t[t.action.isin(["Browsing", "Take", "Glance"])].copy()
    s["a"] = (s.action == "Glance").astype(np.uint8) + 1
    s["cx"] = (s.position_x_meters / 0.5).round()
    s["cy"] = (s.position_y_meters / 0.5).round()
    g = s.groupby(["visitor_id", "cx", "cy"], sort=False).agg(
        x=("position_x_meters", "mean"), y=("position_y_meters", "mean"), a=("a", "min"), h=("h", "min")).reset_index()
    g = g.sample(frac=1, random_state=0)
    xy = np.empty((len(g), 2), dtype=np.uint16)
    xy[:, 0] = np.clip(np.round(g.x * S), 0, W)
    xy[:, 1] = np.clip(np.round(g.y * S), 0, H)
    fn = f"{out}/standing/{date}.bin"
    with open(fn, "wb") as fh:
        fh.write(struct.pack("<4sI", b"STD1", len(g)))
        fh.write(xy.tobytes())
        fh.write(g.a.to_numpy(np.uint8).tobytes())
        fh.write(g.h.to_numpy(np.uint8).tobytes())
    d = dt.date.fromisoformat(date)
    return {"date": date, "day": DAYS_ID[d.weekday()], "dots": len(g), "browse": int((g.a == 1).sum()), "glance": int((g.a == 2).sum()),
            "visitors": int(g.visitor_id.nunique()), "rows": rows, "measuredShare": round(meas / max(1, rows), 4),
            "kb": os.path.getsize(fn) // 1024, "byHour": [int(x) for x in np.bincount(g.h - 8, minlength=14)[:14]]}


# ---------------------------------------------------------------- alur belanja (PTH1)
def flow(date, t, out):
    v = t[t.shelf_name.isin(SHELF_IDX.keys()) & (t.time_at_shelf_seconds >= 3)]
    v = v.assign(si=v.shelf_name.map(SHELF_IDX).astype(np.int32)).sort_values(["visitor_id", "ts"])
    first = t.groupby("visitor_id").ts.agg(["min", "max"])
    demo = t.groupby("visitor_id").agg(g=("gender", lambda x: x.mode().iat[0] if x.notna().any() else None),
                                       a=("age_group", lambda x: x.mode().iat[0] if x.notna().any() else None))
    off, start, dur, dm, SH, TO, DW = [0], [], [], [], [], [], []
    vid = v.visitor_id.to_numpy(); si = v.si.to_numpy(); ts = v.ts.to_numpy(); dw = v.time_at_shelf_seconds.to_numpy()
    bounds = np.r_[0, np.nonzero(vid[1:] != vid[:-1])[0] + 1, len(vid)]
    for b0, b1 in zip(bounds[:-1], bounds[1:]):
        p = vid[b0]
        t0 = first.at[p, "min"]
        k = []
        for i in range(b0, b1):
            if k and k[-1][0] == si[i]:
                k[-1][2] = max(k[-1][2], ts[i] + dw[i] - (t0 + k[-1][1]))  # gabung kunjungan rak yang sama
            else:
                k.append([si[i], ts[i] - t0, dw[i]])
        for s_, o_, w_ in k:
            SH.append(s_); TO.append(min(65535, max(0, round(o_)))); DW.append(min(65535, max(0, round(w_))))
        off.append(len(SH))
        start.append(round(t0)); dur.append(min(65535, round(first.at[p, "max"] - t0)))
        g, a = demo.at[p, "g"], demo.at[p, "a"]
        dm.append((1 if g == "Male" else 0) | (AGE.get(a, 0) << 1))
    n, ns = len(start), len(SH)
    buf = struct.pack("<4sII", b"PTH1", n, ns) + np.array(off, np.uint32).tobytes() + np.array(start, np.uint32).tobytes() \
        + np.array(dur, np.uint16).tobytes() + np.array(dm, np.uint8).tobytes()
    buf += b"\0" * ((-len(buf)) % 2)
    buf += np.array(SH, np.uint16).tobytes() + np.array(TO, np.uint16).tobytes() + np.array(DW, np.uint16).tobytes()
    fn = f"{out}/flow/paths_{date}.bin.gz"
    open(fn, "wb").write(gzip.compress(buf, 9))
    return {"date": date, "persons": n, "steps": ns, "kb": os.path.getsize(fn) // 1024}


# ---------------------------------------------------------------- pergerakan orang (TRK2, gzip)
_GRID = None
def _grid():
    """Grid walkable 0,25 m dari geometri rak; potongan lintasan yang menembus rak dirutekan lewat lorong."""
    global _GRID
    if _GRID: return _GRID
    from scipy.sparse import coo_matrix
    geo = json.load(open(f"{ROOT}/src/data/floorplan-geometry.json"))
    sh = np.array([s for a in geo["aisles"] for s in a["shelves"]], dtype=float)
    C = S * 0.25
    nx, ny = int(W / C) + 1, int(H / C) + 1
    cx = (np.arange(nx) + 0.5) * C; cy = (np.arange(ny) + 0.5) * C
    blk = np.zeros((ny, nx), bool)
    for x, y, w, h in sh:
        blk[np.searchsorted(cy, y - 4):np.searchsorted(cy, y + h + 4), np.searchsorted(cx, x - 4):np.searchsorted(cx, x + w + 4)] = True
    idx = -np.ones((ny, nx), int); free = ~blk; idx[free] = np.arange(free.sum())
    rows, cols, ws = [], [], []
    for di, dj, wt in [(0, 1, 1), (1, 0, 1), (1, 1, 1.4142), (1, -1, 1.4142)]:
        if dj >= 0: a = idx[:ny - di, :nx - dj]; b = idx[di:, dj:]
        else: a = idx[:ny - di, -dj:]; b = idx[di:, :nx + dj]
        m = (a >= 0) & (b >= 0)
        rows += [a[m], b[m]]; cols += [b[m], a[m]]; ws += [np.full(m.sum(), wt)] * 2
    G = coo_matrix((np.concatenate(ws), (np.concatenate(rows), np.concatenate(cols))), shape=(free.sum(),) * 2).tocsr()
    fy, fx = np.nonzero(free)
    _GRID = (C, nx, ny, blk, idx, G, fx, fy)
    return _GRID

def tracks(date, t, out):
    from scipy.sparse.csgraph import dijkstra
    C, nx, ny, blk, idx, G, fx, fy = _grid()
    def cell(px, py):
        j = min(nx - 1, max(0, int(px / C))); i = min(ny - 1, max(0, int(py / C)))
        if idx[i, j] >= 0: return idx[i, j]
        for r in range(1, 12):
            k = idx[max(0, i - r):i + r + 1, max(0, j - r):j + r + 1]; k = k[k >= 0]
            if len(k): return k[np.argmin((fx[k] * C - px) ** 2 + (fy[k] * C - py) ** 2)]
        return -1
    def crosses(x0, y0, x1, y1):
        n = int(max(abs(x1 - x0), abs(y1 - y0)) / (C / 2)) + 1
        tt = np.linspace(0, 1, n + 1)
        j = np.clip(((x0 + (x1 - x0) * tt) / C).astype(int), 0, nx - 1); i = np.clip(((y0 + (y1 - y0) * tt) / C).astype(int), 0, ny - 1)
        return blk[i, j].any()
    pred = {}
    def route(a, b):
        if a not in pred:
            if len(pred) > 6000: pred.clear()
            pred[a] = dijkstra(G, indices=a, return_predecessors=True, limit=60 * 4)[1]
        pr = pred[a]; path = []; k = b
        while k != a and k >= 0: path.append(k); k = pr[k]
        if k < 0: return None
        return [(fx[p] * C + C / 2, fy[p] * C + C / 2) for p in path[::-1][::2]]
    d = t[["visitor_id", "ts", "action", "position_x_meters", "position_y_meters"]].copy()
    # 0 lewat, 1 glance, 2 browsing (Take digabung ke browsing)
    d["a"] = d.action.map({"Glance": 1, "Browsing": 2, "Take": 2}).fillna(0).astype(np.uint8)
    d["b"] = (d.ts // 2).astype(int)
    g = d.groupby(["visitor_id", "b"]).agg(ts=("ts", "mean"), x=("position_x_meters", "median"), y=("position_y_meters", "median"), a=("a", "max")).reset_index()
    g = g.sort_values(["visitor_id", "ts"])
    g["xs"] = g.groupby("visitor_id").x.transform(lambda s: s.rolling(3, center=True, min_periods=1).median())
    g["ys"] = g.groupby("visitor_id").y.transform(lambda s: s.rolling(3, center=True, min_periods=1).median())
    vc = g.groupby("visitor_id").size(); g = g[g.visitor_id.isin(vc[vc >= 3].index)]
    tr = []; routed = segs = 0
    for _, v in g.groupby("visitor_id", sort=False):
        T = v["ts"].to_numpy(); X = v["xs"].to_numpy() * S; Y = v["ys"].to_numpy() * S; A = v["a"].to_numpy()
        pts = [(T[0], X[0], Y[0], A[0])]
        for k in range(1, len(T)):
            segs += 1
            if crosses(X[k - 1], Y[k - 1], X[k], Y[k]):
                ca, cb = cell(X[k - 1], Y[k - 1]), cell(X[k], Y[k])
                r = route(ca, cb) if ca >= 0 and cb >= 0 else None
                if r:
                    routed += 1
                    L = np.r_[0, np.cumsum(np.hypot(np.diff([X[k - 1]] + [p[0] for p in r] + [X[k]]), np.diff([Y[k - 1]] + [p[1] for p in r] + [Y[k]])))]
                    for (px, py), l in zip(r, L[1:-1]):
                        pts.append((T[k - 1] + (T[k] - T[k - 1]) * l / L[-1], px, py, A[k - 1]))
            pts.append((T[k], X[k], Y[k], A[k]))
        tr.append((pts[0][0], pts[-1][0], pts))
    meta = {"date": date, "visitors": len(tr), "segments": segs, "routed": routed, "hours": []}
    os.makedirs(f"{out}/people", exist_ok=True)
    for h in range(8, 22):
        h0, h1 = h * 3600, (h + 1) * 3600
        sel = [x for x in tr if x[0] < h1 and x[1] >= h0]
        base = int(min([x[0] for x in sel], default=h0))
        n = sum(len(x[2]) for x in sel)
        starts = np.zeros(len(sel) + 1, np.uint32); tt = np.zeros(n, np.uint16); xy = np.zeros((n, 2), np.uint16); aa = np.zeros(n, np.uint8)
        k = 0
        for i, (_, _, p) in enumerate(sel):
            arr = np.array(p); m = len(arr)
            tt[k:k + m] = np.clip(np.round((arr[:, 0] - base) * 2), 0, 65535)
            xy[k:k + m, 0] = np.clip(np.round(arr[:, 1]), 0, W); xy[k:k + m, 1] = np.clip(np.round(arr[:, 2]), 0, H); aa[k:k + m] = arr[:, 3]
            k += m; starts[i + 1] = k
        buf = struct.pack("<4sIII", b"TRK2", len(sel), n, base) + starts.tobytes() + tt.tobytes() + xy.tobytes() + aa.tobytes()
        fn = f"{out}/people/tracks_{date}_{h:02d}.bin.gz"
        open(fn, "wb").write(gzip.compress(buf, 6))
        meta["hours"].append({"hour": h, "tracks": len(sel), "points": n, "kb": os.path.getsize(fn) // 1024})
    json.dump(meta, open(f"{out}/people/tracks_{date}_meta.json", "w"), indent=1)
    return {"date": date, "visitors": len(tr), "kb": sum(x["kb"] for x in meta["hours"])}


def work(args):
    path, only, out = args
    date = re.search(r"(\d{4}-\d{2}-\d{2})", os.path.basename(path)).group(1)
    t, rows, meas = load(path)
    res = {"date": date}
    if "daily" in only: res["daily"] = daily(date, t, rows, meas)
    if "mayora" in only: res["mayora"], res["bench"] = shelf_stats(t)
    if "standing" in only: res["standing"] = standing(date, t, rows, meas, out)
    if "flow" in only: res["flow"] = flow(date, t, out)
    if "people" in only: res["people"] = tracks(date, t, out)
    print(date, {k: (v.get("kb") if isinstance(v, dict) and "kb" in v else "ok") for k, v in res.items() if k != "date"}, flush=True)
    return res


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("--only", default="daily,mayora,standing,flow")
    ap.add_argument("--dates", default="")
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--out", default=f"{ROOT}/public")
    a = ap.parse_args()
    only = set(a.only.split(","))
    files = sorted(glob.glob(os.path.join(os.path.expanduser(a.src), "ai_shopper_events_*.parquet")))
    if a.dates: files = [f for f in files if any(d in f for d in a.dates.split(","))]
    os.makedirs(f"{a.out}/standing", exist_ok=True); os.makedirs(f"{a.out}/flow", exist_ok=True)
    with ProcessPoolExecutor(a.workers) as ex:
        res = sorted(ex.map(work, [(f, only, a.out) for f in files]), key=lambda r: r["date"])
    src = "shopper_events_nov10_dec17 (ai_shopper_events), baris Measured 08–22 WIB"
    if "daily" in only:
        json.dump({"source": src, "dates": [r["daily"] for r in res]}, open(f"{ROOT}/src/data/daily.json", "w"), separators=(",", ":"))
    if "mayora" in only:
        for s in MAYORA["shelves"]:
            s["stats"] = {r["date"]: r["mayora"][s["name"]] for r in res if s["name"] in r["mayora"]}
        MAYORA["source"] = src + "; browsing = Browsing/Take, glance = hanya Glance; ID unik per rak"
        json.dump(MAYORA, open(f"{ROOT}/src/data/mayora-shelves.json", "w"))
        json.dump({"source": src + "; semua rak dengan ≥50 ID lewat; rasio = ID unik browsing/glance ÷ ID unik lewat",
                   "dates": {r["date"]: r["bench"] for r in res}}, open(f"{ROOT}/src/data/shelf-benchmark.json", "w"), indent=1)
    if "standing" in only:
        json.dump({"pxPerMeter": S, "cellMeters": 0.5, "dates": [r["standing"] for r in res]}, open(f"{a.out}/standing/meta.json", "w"), indent=1)
    if "flow" in only:
        json.dump({"dates": [r["flow"] for r in res]}, open(f"{a.out}/flow/meta.json", "w"), indent=1)
    if "people" in only:
        old = {}
        try: old = {d["date"]: d for d in json.load(open(f"{a.out}/people/dates.json"))["dates"]}
        except Exception: pass
        for r in res: old[r["date"]] = r["people"]
        json.dump({"dates": sorted(old.values(), key=lambda d: d["date"])}, open(f"{a.out}/people/dates.json", "w"), indent=1)


if __name__ == "__main__":
    main()
