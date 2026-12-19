export const fmt = (n: number) => Math.round(n).toLocaleString("id-ID");
export const pct = (n: number, d = 1) =>
  n.toLocaleString("id-ID", { minimumFractionDigits: d, maximumFractionDigits: d }) + "%";
export const compact = (n: number) =>
  n >= 1000 ? (n / 1000).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + "K" : String(n);

/** Ramp sekuensial satu hue (merah-oranye), terang -> gelap; domain = share min..maks tabel aisle aktif. */
export const HEAT_RAMP = ["#fde6d2", "#fbc79f", "#f6a06d", "#ec7442", "#d4502a", "#a8361b", "#7a2512"];
export function heatColor(share: number | null | undefined, min = 0, max = 5): string {
  if (share == null) return "var(--map-unknown)";
  const t = Math.max(0, Math.min(1, (share - min) / Math.max(1e-9, max - min)));
  const idx = Math.min(HEAT_RAMP.length - 1, Math.floor(t * HEAT_RAMP.length));
  return HEAT_RAMP[idx];
}
/** teks gelap/terang di atas warna heat */
export const heatInk = (share: number, min: number, max: number) => ((share - min) / Math.max(1e-9, max - min) > 0.55 ? "#fff" : "#191919");
export function minIndex(arr: number[]) {
  return arr.reduce((bi, v, i, a) => (v < a[bi] ? i : bi), 0);
}
