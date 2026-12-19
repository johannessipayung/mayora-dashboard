/**
 * Traffic toko & aisle per tanggal dari shopper_events_nov10_dec17 (lihat scripts/build_data.py).
 * Semua angka heatmap, tur insight, dan panel aisle dihitung dari sini untuk rentang tanggal + periode terpilih.
 */
import daily from "@/data/daily.json";
import type { PeriodKey } from "@/data/insights";

export type DayData = {
  date: string; day: string; weekend: boolean; storeIn: number; hourly: number[];
  visitors: number; rows: number; measuredShare: number; aisles: Record<string, number>; female: number;
};
export const DAYS_DATA = (daily as { dates: DayData[] }).dates;
export const ALL_DATES = DAYS_DATA.map((d) => d.date);
export const FIRST_DATE = ALL_DATES[0];
export const LAST_DATE = ALL_DATES[ALL_DATES.length - 1];

/** Gender baru dianggap andal mulai 28 Nov 2026. */
export const GENDER_FROM = "2026-11-28";
export const hasGender = (date: string) => date >= GENDER_FROM;

const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const HARI3 = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const d0 = (s: string) => new Date(s + "T00:00:00");
export const shortDate = (s: string) => { const d = d0(s); return `${d.getDate()} ${BULAN[d.getMonth()]}`; };
export const dayDate = (s: string) => { const d = d0(s); return `${HARI3[d.getDay()]} ${d.getDate()} ${BULAN[d.getMonth()]}`; };
export const isWeekendDate = (s: string) => { const w = d0(s).getDay(); return w === 0 || w >= 5; };

/** Rentang: per minggu (Selasa 10 Nov … ) + seluruh data. */
export type RangeKey = string; // "all" | "w:<tanggal awal>"
export type Range = { key: RangeKey; label: string; dates: string[] };
function buildRanges(): Range[] {
  const weeks: Range[] = [];
  let cur: string[] = [];
  for (const d of ALL_DATES) {
    // minggu dimulai Senin
    if (cur.length && d0(d).getDay() === 1) { weeks.push(mk(cur)); cur = []; }
    cur.push(d);
  }
  if (cur.length) weeks.push(mk(cur));
  return [{ key: "all", label: `Semua · ${shortDate(FIRST_DATE)} – ${shortDate(LAST_DATE)}`, dates: ALL_DATES }, ...weeks];
  function mk(ds: string[]): Range {
    const a = d0(ds[0]), b = d0(ds[ds.length - 1]);
    const lab = a.getMonth() === b.getMonth() ? `${a.getDate()}–${b.getDate()} ${BULAN[b.getMonth()]}` : `${shortDate(ds[0])} – ${shortDate(ds[ds.length - 1])}`;
    return { key: `w:${ds[0]}`, label: lab, dates: ds };
  }
}
export const RANGES = buildRanges();
export const DEFAULT_RANGE: RangeKey = "all";
export const rangeOf = (k: RangeKey) => RANGES.find((r) => r.key === k) ?? RANGES[0];

export function daysOf(range: RangeKey, period: PeriodKey): DayData[] {
  const set = new Set(rangeOf(range).dates);
  return DAYS_DATA.filter((d) => set.has(d.date) && (period === "combined" || (period === "weekend") === d.weekend));
}

/** Store IN rata-rata per jam per hari (08–22). */
export function hourlyAvgPerDay(period: PeriodKey, range: RangeKey): number[] {
  const ds = daysOf(range, period);
  return Array.from({ length: 14 }, (_, i) => ds.reduce((s, d) => s + d.hourly[i], 0) / Math.max(1, ds.length));
}
export function storeInAvg(period: PeriodKey, range: RangeKey) {
  const ds = daysOf(range, period);
  return ds.reduce((s, d) => s + d.storeIn, 0) / Math.max(1, ds.length);
}

export type AisleRow = { name: string; share: number; perDay: number; rank: number };
export type AisleTable = { rows: AisleRow[]; byName: Record<string, AisleRow>; total: number; nDays: number; maxShare: number; minShare: number };
const memo = new Map<string, AisleTable>();
/** Share aisle = pengunjung unik aisle ÷ jumlah pengunjung unik semua aisle (rak kasir tidak dihitung). */
export function aisleTable(period: PeriodKey, range: RangeKey): AisleTable {
  const key = `${period}|${range}`;
  const hit = memo.get(key);
  if (hit) return hit;
  const ds = daysOf(range, period);
  const sum: Record<string, number> = {};
  for (const d of ds) for (const [a, v] of Object.entries(d.aisles)) if (!a.startsWith("Cashier")) sum[a] = (sum[a] ?? 0) + v;
  const total = Object.values(sum).reduce((s, v) => s + v, 0) || 1;
  const rows = Object.entries(sum).map(([name, v]) => ({ name, share: (v / total) * 100, perDay: v / Math.max(1, ds.length), rank: 0 }))
    .sort((a, b) => b.share - a.share);
  rows.forEach((r, i) => { r.rank = i + 1; });
  const t: AisleTable = { rows, byName: Object.fromEntries(rows.map((r) => [r.name, r])), total, nDays: ds.length,
    maxShare: rows[0]?.share ?? 1, minShare: rows[rows.length - 1]?.share ?? 0 };
  memo.set(key, t);
  return t;
}

/** Aisle lebih ramai di hari kerja atau akhir pekan (selisih share ≥ 5% relatif). */
export function busierOn(name: string, range: RangeKey): "weekday" | "weekend" | "same" | null {
  const a = aisleTable("weekday", range).byName[name], b = aisleTable("weekend", range).byName[name];
  if (!a || !b) return null;
  const r = b.share / a.share;
  return r >= 1.05 ? "weekend" : r <= 0.95 ? "weekday" : "same";
}

export const peakIndex = (arr: number[]) => arr.reduce((bi, v, i, a) => (v > a[bi] ? i : bi), 0);
