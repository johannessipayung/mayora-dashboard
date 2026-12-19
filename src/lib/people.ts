"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { MAYORA_SHELVES, splitShelfName } from "./mayora";

/**
 * Lintasan pengunjung per tanggal (shopper_events_nov10_dec17, baris Measured; lihat scripts/build_data.py).
 * Tiap visitor_id tampil dari deteksi pertama sampai terakhir. Posisi diringkas per 2 detik (median),
 * dihaluskan (median bergulir 3), dan potongan yang memotong rak dirutekan lewat lorong.
 * File per jam "TRK2" (gzip): nTracks, nPoints, base(detik), starts(Uint32 nTracks+1), t(Uint16, 0,5 dtk sejak base),
 * xy(Uint16×2, px denah), aksi(Uint8). Berisi semua lintasan yang beririsan dengan jam itu.
 */
export type Dot = { id: number; x: number; y: number; a: number; o: number };
export type Trail = { id: number; d: string; a: number };
export type Pick = { hour: number; idx: number };
export type Journey = {
  d: string; start: [number, number]; end: [number, number]; cur: [number, number] | null;
  stops: { x: number; y: number; a: number }[];
  t0: number; t1: number; dist: number; glanceSec: number; browseSec: number; clipped: boolean; bbox: [number, number, number, number];
  mayora: { name: string; label: string; act: number }[];
};
type HourTracks = { hour: number; n: number; starts: Uint32Array; t: Int32Array; xy: Uint16Array; a: Uint8Array; t0: Int32Array; t1: Int32Array };
export type PeopleMeta = { date: string; visitors: number; segments: number; routed: number; hours: { hour: number; tracks: number; points: number; kb: number }[] };

/** Tanggal yang punya file lintasan (public/people/dates.json). */
export type PeopleDate = { date: string; visitors: number; kb: number };
export function usePeopleDates(enabled: boolean) {
  const [d, setD] = useState<PeopleDate[] | null>(null);
  useEffect(() => {
    if (!enabled || d) return;
    fetch("/people/dates.json").then((r) => r.json()).then((j) => setD(j.dates)).catch(() => setD([]));
  }, [enabled, d]);
  return d;
}
async function gunzip(r: Response) {
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const ds = new DecompressionStream("gzip");
  return new Response(r.body!.pipeThrough(ds)).arrayBuffer();
}
export const DAY_START = 8 * 3600;
export const DAY_END = 22 * 3600;
/** Kode aksi per titik lintasan: 0 lewat, 1 Glance (melirik), 2 Browsing (Take digabung ke Browsing). */
export const ACTION_LABEL = ["Lewat", "Glance", "Browsing"];
export const ACTION_COLOR = ["var(--series-weekday)", "#2a78d6", "#f47230"];
const TRAIL_SEC = 60;

const cache = new Map<string, Promise<HourTracks>>();
function loadHour(date: string, h: number): Promise<HourTracks> {
  const key = `${date}_${h}`;
  if (!cache.has(key)) {
    const p = fetch(`/people/tracks_${date}_${String(h).padStart(2, "0")}.bin.gz`).then(gunzip)
      .then((buf) => {
        const dv = new DataView(buf);
        if (String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)) !== "TRK2") throw new Error("format tidak dikenal");
        const n = dv.getUint32(4, true), np = dv.getUint32(8, true), base = dv.getUint32(12, true);
        let o = 16;
        const starts = new Uint32Array(buf.slice(o, o + (n + 1) * 4)); o += (n + 1) * 4;
        const t16 = new Uint16Array(buf.slice(o, o + np * 2)); o += np * 2;
        const t = new Int32Array(np);
        for (let i = 0; i < np; i++) t[i] = base * 10 + t16[i] * 5; // satuan 0,5 dtk → desidetik
        const xy = new Uint16Array(buf.slice(o, o + np * 4)); o += np * 4;
        const a = new Uint8Array(buf.slice(o, o + np));
        const t0 = new Int32Array(n), t1 = new Int32Array(n);
        for (let i = 0; i < n; i++) { t0[i] = t[starts[i]]; t1[i] = t[starts[i + 1] - 1]; }
        return { hour: h, n, starts, t, xy, a, t0, t1 };
      });
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return cache.get(key)!;
}

/** indeks titik terakhir dengan waktu ≤ ds dalam lintasan [s, e) */
function seek(t: Int32Array, s: number, e: number, ds: number) {
  let lo = s, hi = e - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (t[m] <= ds) lo = m; else hi = m - 1; }
  return lo;
}

export function fmtClock(sec: number) {
  const s = Math.floor(sec);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}`;
}

export function usePeopleMeta(enabled: boolean, date: string | null) {
  const [meta, setMeta] = useState<PeopleMeta | null>(null);
  useEffect(() => {
    if (!enabled || !date || meta?.date === date) return;
    setMeta(null);
    fetch(`/people/tracks_${date}_meta.json`).then((r) => r.json()).then(setMeta).catch(() => {});
  }, [enabled, date, meta]);
  return meta;
}

export function usePeoplePlayback(enabled: boolean, opts: { trail: boolean; date: string | null }) {
  const [time, setTime] = useState(19 * 3600);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(10);
  const [hours, setHours] = useState<Record<number, HourTracks>>({});
  const [pick, setPick] = useState<Pick | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timeRef = useRef(time);
  timeRef.current = time;
  const hour = Math.min(21, Math.floor(time / 3600));

  // ganti tanggal = buang jam yang sudah dimuat
  const [hDate, setHDate] = useState(opts.date);
  if (hDate !== opts.date) { setHDate(opts.date); setHours({}); setPick(null); }
  useEffect(() => {
    if (!enabled || !opts.date) return;
    const date = opts.date;
    [hour, hour + 1].filter((h) => h >= 8 && h <= 21 && !hours[h]).forEach((h) => {
      loadHour(date, h).then((d) => { if (date === opts.date) setHours((s) => ({ ...s, [h]: d })); }).catch((e) => setError(String(e)));
    });
  }, [enabled, hour, hours, opts.date]);

  useEffect(() => {
    if (!enabled || !playing) return;
    let raf = 0, last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      let t = timeRef.current + dt * speed;
      if (t >= DAY_END) t = DAY_START;
      setTime(t);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [enabled, playing, speed]);

  const cur = hours[hour];
  const { dots, trail } = useMemo(() => {
    const dots: Dot[] = [], trail: Trail[] = [];
    if (!cur) return { dots, trail };
    const ds = time * 10;
    for (let i = 0; i < cur.n; i++) {
      if (ds < cur.t0[i] || ds > cur.t1[i]) continue;
      const s = cur.starts[i], e = cur.starts[i + 1];
      const k = seek(cur.t, s, e, ds);
      let x = cur.xy[k * 2], y = cur.xy[k * 2 + 1];
      if (k + 1 < e) {
        const f = (ds - cur.t[k]) / Math.max(1, cur.t[k + 1] - cur.t[k]);
        x += (cur.xy[(k + 1) * 2] - x) * f;
        y += (cur.xy[(k + 1) * 2 + 1] - y) * f;
      }
      // muncul/hilang halus di awal & akhir deteksi
      const o = Math.max(0.25, Math.min(1, (ds - cur.t0[i]) / 30, (cur.t1[i] - ds) / 30));
      dots.push({ id: i, x, y, a: cur.a[k], o });
      if (opts.trail) {
        const k0 = seek(cur.t, s, e, ds - TRAIL_SEC * 10);
        if (k > k0) {
          let d = `M${cur.xy[k0 * 2]} ${cur.xy[k0 * 2 + 1]}`;
          for (let j = k0 + 1; j <= k; j++) d += `L${cur.xy[j * 2]} ${cur.xy[j * 2 + 1]}`;
          d += `L${x.toFixed(0)} ${y.toFixed(0)}`;
          trail.push({ id: i, d, a: cur.a[k] });
        }
      }
    }
    return { dots, trail };
  }, [cur, time, opts.trail]);

  const pickTrack = pick ? hours[pick.hour] : undefined;
  const journeyStatic = useMemo(() => (pickTrack && pick ? buildJourney(pickTrack, pick.idx) : null), [pickTrack, pick]);
  const journey: Journey | null = useMemo(() => {
    if (!journeyStatic || !pickTrack || !pick) return null;
    const ds = time * 10;
    let cur: [number, number] | null = null;
    if (ds >= journeyStatic.t0 * 10 && ds <= journeyStatic.t1 * 10) {
      const s = pickTrack.starts[pick.idx], e = pickTrack.starts[pick.idx + 1];
      const k = seek(pickTrack.t, s, e, ds);
      let x = pickTrack.xy[k * 2], y = pickTrack.xy[k * 2 + 1];
      if (k + 1 < e) {
        const f = (ds - pickTrack.t[k]) / Math.max(1, pickTrack.t[k + 1] - pickTrack.t[k]);
        x += (pickTrack.xy[(k + 1) * 2] - x) * f; y += (pickTrack.xy[(k + 1) * 2 + 1] - y) * f;
      }
      cur = [x, y];
    }
    return { ...journeyStatic, cur };
  }, [journeyStatic, pickTrack, pick, time]);
  const pickDot = (id: number | null) => setPick(id == null || !cur ? null : { hour: cur.hour, idx: id });

  return { time, setTime, playing, setPlaying, speed, setSpeed, dots, trail, active: dots.length, loading: enabled && !cur, error, journey, pickDot, pick };
}

const PX_PER_M = 31.4465;
function nearPoly(x: number, y: number, poly: number[][], tol: number) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-9) + xi) inside = !inside;
  }
  if (inside) return true;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[j], [bx, by] = poly[i];
    const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L));
    if (Math.hypot(x - (ax + t * dx), y - (ay + t * dy)) <= tol) return true;
  }
  return false;
}
const SHELF_BOX = MAYORA_SHELVES.map((s) => {
  const xs = s.poly.map((p) => p[0]), ys = s.poly.map((p) => p[1]);
  return { s, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
});

/** Ringkasan satu lintasan: jalur penuh, jarak, lama glance/browsing, dan rak Mayora yang dilalui. */
function buildJourney(h: HourTracks, i: number): Omit<Journey, "cur"> {
  const s = h.starts[i], e = h.starts[i + 1];
  let d = "", dist = 0, glanceSec = 0, browseSec = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  const stops: Journey["stops"] = [];
  const hit = new Map<string, number>();
  const tol = 1.2 * PX_PER_M; // ±1,2 m dari tepi rak
  for (let k = s; k < e; k++) {
    const x = h.xy[k * 2], y = h.xy[k * 2 + 1], a = h.a[k];
    d += (k === s ? "M" : "L") + x + " " + y;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    if (k > s) {
      dist += Math.hypot(x - h.xy[(k - 1) * 2], y - h.xy[(k - 1) * 2 + 1]);
      const dt = (h.t[k] - h.t[k - 1]) / 10;
      if (h.a[k - 1] === 1) glanceSec += dt; else if (h.a[k - 1] === 2) browseSec += dt;
    }
    if (a && (k === s || h.a[k - 1] !== a)) stops.push({ x, y, a });
    for (const b of SHELF_BOX) {
      if (x < b.x0 - tol || x > b.x1 + tol || y < b.y0 - tol || y > b.y1 + tol) continue;
      if (nearPoly(x, y, b.s.poly, a ? tol : tol * 0.6)) hit.set(b.s.name, Math.max(hit.get(b.s.name) ?? 0, a));
    }
  }
  const base = (h.hour - 1) * 36000; // desidetik
  return {
    d, stops, dist: dist / PX_PER_M, glanceSec, browseSec, bbox: [x0, y0, x1, y1],
    start: [h.xy[s * 2], h.xy[s * 2 + 1]], end: [h.xy[(e - 1) * 2], h.xy[(e - 1) * 2 + 1]],
    t0: h.t[s] / 10, t1: h.t[e - 1] / 10,
    // file jam memotong lintasan di (jam-1):00 dan ±4,5 jam setelahnya
    clipped: h.t[s] <= base + 5 || h.t[e - 1] >= base + 163000,
    mayora: [...hit.entries()].map(([name, act]) => ({ name, label: splitShelfName(name).label, act })).sort((a, b) => b.act - a.act),
  };
}
