"use client";
import { useEffect, useState } from "react";

/**
 * Titik berdiri per tanggal (shopper_events, baris Measured, aksi Stop/Take, 08–22 WIB).
 * 1 titik = 1 pengunjung (visitor_id) yang berdiri di satu lokasi (sel 0,5 m), di posisi rata-ratanya.
 * File: "STD1", n, Uint16 [x,y]×n (px floorplan), Uint8 aksi×n (1 berhenti, 2 ambil), Uint8 jam×n.
 */
export type StandingDate = {
  date: string; day: string; dots: number; stop: number; take: number; visitors: number;
  rows: number; measuredShare: number; kb: number; byHour: number[];
};
export type StandingMeta = { pxPerMeter: number; cellMeters: number; dates: StandingDate[] };
type Raw = { n: number; xy: Uint16Array; a: Uint8Array; h: Uint8Array };

const W = 3750, H = 3368;
export const STAND_COLOR: Record<1 | 2, string> = { 1: "#f47230", 2: "#00b894" };
export const STAND_LABEL: Record<1 | 2, string> = { 1: "Berhenti", 2: "Ambil produk" };

const cache = new Map<string, Promise<Raw>>();
function load(date: string): Promise<Raw> {
  if (!cache.has(date)) {
    const p = fetch(`/standing/${date}.bin`).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.arrayBuffer();
    }).then((buf) => {
      const dv = new DataView(buf);
      if (String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)) !== "STD1") throw new Error("format tidak dikenal");
      const n = dv.getUint32(4, true);
      const xy = new Uint16Array(buf.slice(8, 8 + n * 4));
      const a = new Uint8Array(buf, 8 + n * 4, n);
      const h = new Uint8Array(buf, 8 + n * 5, n);
      return { n, xy, a, h };
    });
    p.catch(() => cache.delete(date));
    cache.set(date, p);
  }
  return cache.get(date)!;
}

export function useStandingMeta(enabled: boolean) {
  const [meta, setMeta] = useState<StandingMeta | null>(null);
  useEffect(() => {
    if (!enabled || meta) return;
    fetch("/standing/meta.json").then((r) => r.json()).then(setMeta).catch(() => {});
  }, [enabled, meta]);
  return meta;
}

export type StandingFilter = { date: string; stop: boolean; take: boolean; hour: number | null };

/** Menggambar titik ke kanvas seukuran denah, dikembalikan sebagai URL gambar untuk lapisan SVG. */
export function useStandingImage(enabled: boolean, f: StandingFilter) {
  const [url, setUrl] = useState<string | null>(null);
  const [shown, setShown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled || !f.date) return;
    let cancelled = false;
    let made: string | null = null;
    setLoading(true);
    setError(null);
    load(f.date).then((d) => {
      if (cancelled) return;
      const c = document.createElement("canvas");
      c.width = W; c.height = H;
      const ctx = c.getContext("2d")!;
      const R = { 1: 4.5, 2: 3.2 } as const; // px denah (≈0,14 m / 0,10 m)
      let count = 0;
      // hari ramai (≥300 rb titik) memakai opasitas lebih rendah agar kepadatan tetap terbaca
      let visible = 0;
      for (let i = 0; i < d.n; i++) if (((d.a[i] === 1 && f.stop) || (d.a[i] === 2 && f.take)) && (f.hour == null || d.h[i] === f.hour)) visible++;
      const k = Math.min(1, Math.sqrt(120000 / Math.max(1, visible)));
      // Berhenti dulu, ambil produk di atasnya (lebih jarang)
      for (const act of [1, 2] as const) {
        if ((act === 1 && !f.stop) || (act === 2 && !f.take)) continue;
        ctx.fillStyle = STAND_COLOR[act];
        ctx.globalAlpha = (act === 1 ? 0.5 : 0.45) * Math.max(0.35, k);
        const r = R[act];
        ctx.beginPath();
        for (let i = 0; i < d.n; i++) {
          if (d.a[i] !== act) continue;
          if (f.hour != null && d.h[i] !== f.hour) continue;
          const x = d.xy[i * 2], y = d.xy[i * 2 + 1];
          ctx.moveTo(x + r, y);
          ctx.arc(x, y, r, 0, Math.PI * 2);
          count++;
          // isi per potongan: path raksasa (ratusan ribu lingkaran) bisa gagal digambar
          if (count % 4000 === 0) { ctx.fill(); ctx.beginPath(); }
        }
        ctx.fill();
      }
      c.toBlob((b) => {
        if (cancelled || !b) return;
        made = URL.createObjectURL(b);
        setUrl((old) => { if (old) URL.revokeObjectURL(old); return made; });
        setShown(count);
        setLoading(false);
      }, "image/png");
    }).catch((e) => { if (!cancelled) { setError(String(e)); setLoading(false); } });
    return () => { cancelled = true; };
  }, [enabled, f.date, f.stop, f.take, f.hour]);

  return { url: enabled ? url : null, shown, loading, error };
}
