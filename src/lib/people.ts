"use client";
import { useEffect, useMemo, useRef, useState } from "react";

/**
 * Posisi pengunjung dari data kamera (shopper_events 16 Nov 2026, baris Measured).
 * Satu file biner per jam: header "PPL1", nFrames, nPoints, offsets(Uint32 nFrames+1),
 * points(Uint16 [id, xPx, yPx, aksi] × nPoints). 1 frame = 10 detik; posisi = posisi
 * terakhir tiap ID pada frame itu, dalam piksel floorplan (31,45 px/m).
 */
export type HourData = { hour: number; nF: number; offs: Uint32Array; pts: Uint16Array };
export type PeopleMeta = {
  date: string; day: string; step: number; pxPerMeter: number; source: string;
  rowsTotal: number; rowsUsed: number; visitorIds: number;
  hours: { hour: number; file: string; frames: number; points: number; uniqueIds: number; avgActive: number; maxActive: number; stop: number; take: number }[];
};
export type Dot = { id: number; x: number; y: number; a: number; o: number };

export const PEOPLE_DATE = "2026-11-16";
export const STEP = 10;
export const DAY_START = 8 * 3600;
export const DAY_END = 22 * 3600;
export const ACTION_LABEL = ["Lewat", "Berhenti", "Ambil produk"];
export const ACTION_COLOR = ["var(--series-weekday)", "var(--series-weekend)", "var(--people-take)"];

const cache = new Map<number, Promise<HourData>>();

function loadHour(h: number): Promise<HourData> {
  if (!cache.has(h)) {
    const p = fetch(`/people/${PEOPLE_DATE}_${String(h).padStart(2, "0")}.bin`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.arrayBuffer();
      })
      .then((buf) => {
        const dv = new DataView(buf);
        const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
        if (magic !== "PPL1") throw new Error("format tidak dikenal");
        const nF = dv.getUint32(4, true);
        const nP = dv.getUint32(8, true);
        const offs = new Uint32Array(buf.slice(12, 12 + (nF + 1) * 4));
        const start = 12 + (nF + 1) * 4;
        const pts = new Uint16Array(buf.slice(start, start + nP * 8));
        return { hour: h, nF, offs, pts };
      });
    p.catch(() => cache.delete(h));
    cache.set(h, p);
  }
  return cache.get(h)!;
}

function frameDots(d: HourData, f: number): Dot[] {
  const out: Dot[] = [];
  if (f < 0 || f >= d.nF) return out;
  for (let i = d.offs[f]; i < d.offs[f + 1]; i++) {
    const k = i * 4;
    out.push({ id: d.pts[k], x: d.pts[k + 1], y: d.pts[k + 2], a: d.pts[k + 3], o: 1 });
  }
  return out;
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
    fetch(`/people/${PEOPLE_DATE}_meta.json`).then((r) => r.json()).then(setMeta).catch(() => {});
  }, [enabled, meta]);
  return meta;
}

/** Pemutar: waktu (detik sejak 00:00), interpolasi posisi antar frame, jejak opsional. */
export function usePeoplePlayback(enabled: boolean, opts: { trail: boolean }) {
  const [time, setTime] = useState(19 * 3600);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(30);
  const [hours, setHours] = useState<Record<number, HourData>>({});
  const [error, setError] = useState<string | null>(null);
  const timeRef = useRef(time);
  timeRef.current = time;

  const hour = Math.min(21, Math.floor(time / 3600));

  // muat jam berjalan + jam berikutnya
  useEffect(() => {
    if (!enabled) return;
    [hour, hour + 1].filter((h) => h >= 8 && h <= 21 && !hours[h]).forEach((h) => {
      loadHour(h).then((d) => setHours((s) => ({ ...s, [h]: d }))).catch((e) => setError(String(e)));
    });
  }, [enabled, hour, hours]);

  // loop animasi
  useEffect(() => {
    if (!enabled || !playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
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
  const loading = enabled && !cur;

  const { dots, trail, active } = useMemo(() => {
    if (!cur) return { dots: [] as Dot[], trail: [] as Dot[], active: 0 };
    const rel = (time - hour * 3600) / STEP;
    const f = Math.min(cur.nF - 1, Math.floor(rel));
    const frac = Math.min(1, Math.max(0, rel - f));
    const A = frameDots(cur, f);
    const nextH = f + 1 < cur.nF ? cur : hours[hour + 1];
    const B = nextH ? frameDots(nextH, f + 1 < cur.nF ? f + 1 : 0) : [];
    const bMap = new Map(B.map((d) => [d.id, d]));
    const aIds = new Set(A.map((d) => d.id));
    const out: Dot[] = A.map((d) => {
      const n = bMap.get(d.id);
      // titik bergerak halus ke posisi berikutnya; yang hilang memudar
      return n ? { ...d, x: d.x + (n.x - d.x) * frac, y: d.y + (n.y - d.y) * frac, a: frac > 0.5 ? n.a : d.a } : { ...d, o: 1 - frac };
    });
    for (const d of B) if (!aIds.has(d.id)) out.push({ ...d, o: frac });
    const tr: Dot[] = [];
    if (opts.trail) {
      for (let k = 1; k <= 6; k++) for (const d of frameDots(cur, f - k)) tr.push({ ...d, o: 0.5 - k * 0.07 });
    }
    return { dots: out, trail: tr, active: A.length };
  }, [cur, hours, hour, time, opts.trail]);

  return { time, setTime, playing, setPlaying, speed, setSpeed, dots, trail, active, loading, error };
}
