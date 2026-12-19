/**
 * Label & konstanta tampilan. Semua angka dihitung dari shopper_events_nov10_dec17
 * (src/data/daily.json, lihat scripts/build_data.py dan src/lib/traffic.ts).
 */

export type PeriodKey = "weekday" | "weekend" | "combined";

export const PERIODS: Record<PeriodKey, { label: string; short: string }> = {
  weekday: { label: "Mon–Thu", short: "Hari kerja" },
  weekend: { label: "Fri–Sun", short: "Akhir pekan" },
  combined: { label: "Gabungan", short: "Semua hari" },
};

export const REPORT = {
  store: "AEON BSD",
  hours: "08:00–22:00 WIB",
  author: "PT Teknologi Cerdas Berdaulat Indonesia",
  source: "shopper_events_nov10_dec17",
};

export const HOURS = [
  "08–09", "09–10", "10–11", "11–12", "12–13", "13–14", "14–15",
  "15–16", "16–17", "17–18", "18–19", "19–20", "20–21", "21–22",
] as const;
