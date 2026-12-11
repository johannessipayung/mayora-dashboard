import { AISLES, DAYS, HOURS, PERIODS, REPORT, type PeriodKey } from "@/data/insights";

export const fmt = (n: number) => n.toLocaleString("id-ID");
export const pct = (n: number, d = 1) =>
  n.toLocaleString("id-ID", { minimumFractionDigits: d, maximumFractionDigits: d }) + "%";
export const compact = (n: number) =>
  n >= 1000 ? (n / 1000).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + "K" : String(n);

export const daysOf = (p: PeriodKey) => (p === "combined" ? DAYS : DAYS.filter((d) => d.period === p));

/** Total store IN per jam untuk suatu periode (jumlah dari matriks slide 21). */
export function hourlyTotals(p: PeriodKey): number[] {
  const ds = daysOf(p);
  return HOURS.map((_, i) => ds.reduce((s, d) => s + d.hourly[i], 0));
}

export function periodTotal(p: PeriodKey): number {
  return daysOf(p).reduce((s, d) => s + d.total, 0);
}

export function hourlyAvgPerDay(p: PeriodKey): number[] {
  const n = PERIODS[p].nDays;
  return hourlyTotals(p).map((v) => v / n);
}

export function hourlyShare(p: PeriodKey): number[] {
  const t = periodTotal(p);
  return hourlyTotals(p).map((v) => (v / t) * 100);
}

export const WEEKDAY_TOTAL = periodTotal("weekday"); // 37.484
export const WEEKEND_TOTAL = periodTotal("weekend"); // 48.634
export const WEEKEND_SHARE = (WEEKEND_TOTAL / REPORT.storeInTotal) * 100; // 56,5%
export const WEEKDAY_AVG = WEEKDAY_TOTAL / 4; // 9.371
export const FRI_VS_WEEKDAY = (DAYS.find((d) => d.key === "fri")!.total / WEEKDAY_AVG - 1) * 100; // +27%

export function aisleShare(name: string, p: PeriodKey): number | null {
  const a = AISLES.find((x) => x.name === name);
  if (!a) return null;
  return p === "combined" ? a.combined.share : a[p].share;
}
export function aisleCount(name: string, p: PeriodKey): number | null {
  const a = AISLES.find((x) => x.name === name);
  if (!a) return null;
  return p === "combined" ? a.combined.count : a[p].count;
}
export function aisleRank(name: string, p: PeriodKey): number | null {
  const a = AISLES.find((x) => x.name === name);
  if (!a) return null;
  return p === "combined" ? a.rank : a[p].rank;
}

/**
 * Ramp sekuensial satu hue (merah-oranye), terang -> gelap.
 * Index dihitung dari share relatif terhadap rentang top-10 (2,5%–13%).
 */
export const HEAT_RAMP = ["#fde6d2", "#fbc79f", "#f6a06d", "#ec7442", "#d4502a", "#a8361b", "#7a2512"];
export const HEAT_MIN = 2;
export const HEAT_MAX = 13;
export function heatColor(share: number | null): string {
  if (share == null) return "var(--map-unknown)";
  const t = Math.max(0, Math.min(1, (share - HEAT_MIN) / (HEAT_MAX - HEAT_MIN)));
  const idx = Math.min(HEAT_RAMP.length - 1, Math.floor(Math.sqrt(t) * HEAT_RAMP.length));
  return HEAT_RAMP[idx];
}
export function peakIndex(arr: number[]) {
  return arr.reduce((bi, v, i, a) => (v > a[bi] ? i : bi), 0);
}
export function minIndex(arr: number[]) {
  return arr.reduce((bi, v, i, a) => (v < a[bi] ? i : bi), 0);
}
