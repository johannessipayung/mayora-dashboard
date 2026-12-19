"use client";
import { useEffect, useState } from "react";

/**
 * Titik perhatian per tanggal (shopper_events_nov10_dec17, baris Measured, 08–22 WIB).
 * 1 titik = 1 pengunjung (visitor_id) di satu lokasi (sel 0,5 m), di posisi rata-ratanya.
 * Aksi: 1 = Browsing (melihat-lihat rak; Take digabung ke sini), 2 = Glance (melirik sambil jalan). Bila keduanya, Browsing.
 * File: "STD1", n, Uint16 [x,y]×n (px floorplan), Uint8 aksi×n, Uint8 jam×n.
 */
export type StandingDate = {
  date: string; day: string; dots: number; browse: number; glance: number; visitors: number;
  rows: number; measuredShare: number; kb: number; byHour: number[];
};
export type StandingMeta = { pxPerMeter: number; cellMeters: number; dates: StandingDate[] };
type Raw = { n: number; xy: Uint16Array; a: Uint8Array; h: Uint8Array };

const W = 3750, H = 3368;
export const STAND_COLOR: Record<1 | 2, string> = { 1: "#f47230", 2: "#2a78d6" };
export const STAND_LABEL: Record<1 | 2, string> = { 1: "Browsing", 2: "Glance" };
export const STAND_HINT: Record<1 | 2, string> = { 1: "berhenti & melihat-lihat rak", 2: "melirik sambil jalan" };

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

export type StandingFilter = { date: string; browse: boolean; glance: boolean; hour: number | null };

/** Menggambar titik ke kanvas seukuran denah, dikembalikan sebagai URL gambar untuk lapisan SVG. */
export function useStandingImage(enabled: boolean, f: StandingFilter) {
  const [url, setUrl] = useState<string | null>(null);
  const [shown, setShown] = useState(0);
  const [byAct, setByAct] = useState({ browse: 0, glance: 0 });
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
      const R = { 1: 4.5, 2: 5.5 } as const; // px denah (≈0,14–0,17 m)
      const show = (act: 1 | 2) => (act === 1 ? f.browse : f.glance);
      // hari ramai memakai opasitas lebih rendah agar kepadatan tetap terbaca
      let visible = 0;
      for (let i = 0; i < d.n; i++) if (show(d.a[i] as 1 | 2) && (f.hour == null || d.h[i] === f.hour)) visible++;
      const k = Math.min(1, Math.sqrt(120000 / Math.max(1, visible)));
      // Browsing (mayoritas) digambar dulu, Glance (minoritas, ±6%) di atasnya agar tidak tenggelam.
      const alpha = { 1: 0.5 * Math.max(0.35, k), 2: 0.85 };
      let count = 0;
      const n = { 1: 0, 2: 0 };
      for (const act of [1, 2] as const) {
        if (!show(act)) continue;
        let path = new Path2D(), inChunk = 0;
        ctx.globalAlpha = alpha[act];
        ctx.fillStyle = STAND_COLOR[act];
        for (let i = 0; i < d.n; i++) {
          if (d.a[i] !== act) continue;
          if (f.hour != null && d.h[i] !== f.hour) continue;
          const x = d.xy[i * 2], y = d.xy[i * 2 + 1], r = R[act];
          path.moveTo(x + r, y);
          path.arc(x, y, r, 0, Math.PI * 2);
          count++; n[act]++;
          if (++inChunk >= 400) { ctx.fill(path); path = new Path2D(); inChunk = 0; }
        }
        ctx.fill(path);
      }
      c.toBlob((b) => {
        if (cancelled || !b) return;
        made = URL.createObjectURL(b);
        setUrl((old) => { if (old) URL.revokeObjectURL(old); return made; });
        setShown(count);
        setByAct({ browse: n[1], glance: n[2] });
        setLoading(false);
      }, "image/png");
    }).catch((e) => { if (!cancelled) { setError(String(e)); setLoading(false); } });
    return () => { cancelled = true; };
  }, [enabled, f.date, f.browse, f.glance, f.hour]);

  return { url: enabled ? url : null, shown, byAct, loading, error };
}
