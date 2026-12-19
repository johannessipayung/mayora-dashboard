import data from "@/data/mayora-shelves.json";
import bench from "@/data/shelf-benchmark.json";

/** Rak berisi kategori produk Mayora (core_roi_area_categories × core_mayora_categories). */
/** lewat = semua ID di rak; browsing = ID yang Browsing (Take digabung); glance = ID yang hanya melirik; durasi = median detik browsing. */
export type MayoraStat = { lewat: number; browsing: number; glance: number; durasi: number | null };
export type MayoraShelf = { name: string; category: string; code: string; poly: number[][]; cx: number; cy: number; stats: Record<string, MayoraStat> };
export type Bench = { shelves: number; lewat: number; browsing: number; glance: number; browseMedian: number; browseP25: number; browseP75: number; glanceMedian: number };

export const MAYORA_SHELVES = (data as { shelves: MayoraShelf[] }).shelves;
export const MAYORA_CATEGORIES = Array.from(new Set(MAYORA_SHELVES.map((s) => s.category)));
export const MAYORA_RED = "#ea3c3d";
export const BENCH = (bench as { dates: Record<string, Bench> }).dates;
export const DATES = Object.keys(BENCH).sort();
/** Rak dengan lewat < MIN_LEWAT dianggap terlalu sedikit untuk rasio. */
export const MIN_LEWAT = 30;

/** "Cookies Biscuit [1755]" → { label: "Cookies Biscuit", id: "1755" } */
export function splitShelfName(n: string) {
  const m = n.match(/^(.*?)\s*\[(\d+)\]$/);
  return m ? { label: m[1], id: m[2] } : { label: n, id: "" };
}

export function mayoraStat(s: MayoraShelf, date: string): MayoraStat {
  return s.stats[date] ?? { lewat: 0, browsing: 0, glance: 0, durasi: null };
}

export const browseRate = (st: MayoraStat) => (st.lewat >= MIN_LEWAT ? st.browsing / st.lewat : null);
export const glanceRate = (st: MayoraStat) => (st.lewat >= MIN_LEWAT ? st.glance / st.lewat : null);

/**
 * Indeks browsing = rasio browsing rak ÷ median rasio browsing semua rak toko di tanggal yang sama.
 * 1,0 = setara rak rata-rata toko. Dipakai untuk membandingkan antar tanggal karena rasio mentah
 * se-toko berubah besar dari hari ke hari (mis. 11% vs 22%).
 */
export function browseIndex(s: MayoraShelf, date: string) {
  const r = browseRate(mayoraStat(s, date));
  const b = BENCH[date]?.browseMedian;
  return r == null || !b ? null : r / b;
}

/** Rata-rata tertimbang rasio browsing/glance untuk sekumpulan rak (mis. satu kategori). */
export function groupRate(shelves: MayoraShelf[], date: string) {
  let l = 0, b = 0, g = 0;
  for (const s of shelves) { const st = mayoraStat(s, date); l += st.lewat; b += st.browsing; g += st.glance; }
  return { lewat: l, browsing: b, glance: g, browse: l ? b / l : null, glanceR: l ? g / l : null };
}

export function mayoraFocusBox(name: string) {
  const s = MAYORA_SHELVES.find((x) => x.name === name);
  if (!s) return null;
  const w = 900, h = 640;
  return { x: s.cx - w / 2, y: s.cy - h / 2, w, h };
}

export function fmtDate(d: string, o: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }) {
  return new Date(d + "T00:00:00").toLocaleDateString("id-ID", o);
}

/** Warna sekuensial (satu hue, terang→gelap) untuk indeks browsing 0..2. */
const SEQ = ["#fee5d9", "#fcbba1", "#fc9272", "#fb6a4a", "#ef3b2c", "#cb181d", "#99000d"];
export function indexColor(ix: number | null) {
  if (ix == null) return "#c8c8c8";
  const t = Math.max(0, Math.min(1, ix / 2));
  return SEQ[Math.min(SEQ.length - 1, Math.floor(t * SEQ.length))];
}
export const INDEX_RAMP = SEQ;

/** Diverging: turun = oranye, naik = biru, tetap = abu-abu netral. delta dalam poin indeks. */
const DIV_NEG = ["#b35806", "#e08214", "#fdb863"];
const DIV_POS = ["#b2abd2", "#8073ac", "#542788"];
export const DIV_RAMP = [...DIV_NEG, "#d9d9d9", ...DIV_POS];
export function deltaColor(d: number | null) {
  if (d == null) return "#c8c8c8";
  const a = Math.abs(d);
  if (a < 0.1) return "#d9d9d9";
  const k = a < 0.3 ? 2 : a < 0.6 ? 1 : 0;
  return d < 0 ? DIV_NEG[k] : DIV_POS[2 - k];
}
