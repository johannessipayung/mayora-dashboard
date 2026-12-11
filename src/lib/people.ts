"use client";
import { useEffect, useMemo, useRef, useState } from "react";

/**
 * Lintasan pengunjung 16 Nov 2026 (shopper_events, baris Measured).
 * Tiap visitor_id tampil dari deteksi pertama sampai terakhir. Posisi diringkas per 2 detik (median),
 * dihaluskan (median bergulir 3), dan potongan yang memotong rak dirutekan lewat lorong.
 * File per jam "TRK2": nTracks, nPoints, base(detik), starts(Uint32 nTracks+1), t(Uint16, 0,5 dtk sejak base),
 * xy(Uint16×2, px denah), aksi(Uint8). Berisi semua lintasan yang beririsan dengan jam itu.
 */
export type Dot = { id: number; x: number; y: number; a: number; o: number };
export type Trail = { id: number; d: string; a: number };
type HourTracks = { hour: number; n: number; starts: Uint32Array; t: Int32Array; xy: Uint16Array; a: Uint8Array; t0: Int32Array; t1: Int32Array };
export type PeopleMeta = { date: string; visitors: number; segments: number; routed: number; hours: { hour: number; tracks: number; points: number; kb: number }[] };

export const PEOPLE_DATE = "2026-11-16";
export const DAY_START = 8 * 3600;
export const DAY_END = 22 * 3600;
export const ACTION_LABEL = ["Lewat", "Berhenti", "Ambil produk"];
export const ACTION_COLOR = ["var(--series-weekday)", "var(--series-weekend)", "var(--people-take)"];
const TRAIL_SEC = 60;

const cache = new Map<number, Promise<HourTracks>>();
function loadHour(h: number): Promise<HourTracks> {
  if (!cache.has(h)) {
    const p = fetch(`/people/tracks_${PEOPLE_DATE}_${String(h).padStart(2, "0")}.bin`)
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.arrayBuffer(); })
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
    p.catch(() => cache.delete(h));
    cache.set(h, p);
  }
  return cache.get(h)!;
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

export function usePeopleMeta(enabled: boolean) {
  const [meta, setMeta] = useState<PeopleMeta | null>(null);
  useEffect(() => {
    if (!enabled || meta) return;
    fetch(`/people/tracks_${PEOPLE_DATE}_meta.json`).then((r) => r.json()).then(setMeta).catch(() => {});
  }, [enabled, meta]);
  return meta;
}

export function usePeoplePlayback(enabled: boolean, opts: { trail: boolean }) {
  const [time, setTime] = useState(19 * 3600);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(10);
  const [hours, setHours] = useState<Record<number, HourTracks>>({});
  const [error, setError] = useState<string | null>(null);
  const timeRef = useRef(time);
  timeRef.current = time;
  const hour = Math.min(21, Math.floor(time / 3600));

  useEffect(() => {
    if (!enabled) return;
    [hour, hour + 1].filter((h) => h >= 8 && h <= 21 && !hours[h]).forEach((h) => {
      loadHour(h).then((d) => setHours((s) => ({ ...s, [h]: d }))).catch((e) => setError(String(e)));
    });
  }, [enabled, hour, hours]);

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

  return { time, setTime, playing, setPlaying, speed, setSpeed, dots, trail, active: dots.length, loading: enabled && !cur, error };
}
