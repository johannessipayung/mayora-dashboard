/**
 * Store Traffic & Aisle Insights — AEON BSD
 * Sumber: "Steering Committee Mayora - Shopper Analytics 20 Nov 2026.pdf", slide 17–25.
 * Periode: 10–16 Nov 2026 · 08:00–22:00 WIB · Weekend = Fri–Sun.
 * Semua angka di file ini disalin apa adanya dari laporan; turunan (rata-rata, selisih)
 * dihitung di src/lib/metrics.ts.
 */

export type PeriodKey = "weekday" | "weekend" | "combined";

export const PERIODS: Record<PeriodKey, { label: string; short: string; days: string; nDays: number }> = {
  weekday: { label: "Mon–Thu", short: "Weekday", days: "10–12 & 16 Nov", nDays: 4 },
  weekend: { label: "Fri–Sun", short: "Weekend", days: "13–15 Nov", nDays: 3 },
  combined: { label: "Gabungan", short: "7 hari", days: "10–16 Nov", nDays: 7 },
};

export const REPORT = {
  title: "Store Traffic & Aisle Insights",
  client: "PT Mayora Indah Tbk",
  store: "AEON BSD",
  meeting: "Steering Committee · 20 November 2026",
  period: "10–16 Nov 2026",
  hours: "08:00–22:00 WIB",
  author: "PT Teknologi Cerdas Berdaulat Indonesia",
  bottomLine:
    "Fri–Sun membawa 56% traffic mingguan, kedua periode memuncak di 20:00–21:00, dan Cold Beverage & Cut Fruit adalah aisle #1 di setiap periode. Gunakan untuk timing aktivasi dan inspeksi, bukan untuk keputusan penjualan.",
  storeInTotal: 86_118,
  storeInAvgPerDay: 12_303,
  aisleCrossings: { weekday: 348_599, weekend: 449_662, combined: 798_261 },
};

export const HOURS = [
  "08–09", "09–10", "10–11", "11–12", "12–13", "13–14", "14–15",
  "15–16", "16–17", "17–18", "18–19", "19–20", "20–21", "21–22",
] as const;

export type DayRow = {
  key: string;
  dow: string; // label hari (EN, sesuai laporan)
  hari: string; // label hari (ID)
  date: string;
  period: Exclude<PeriodKey, "combined">;
  total: number;
  hourly: number[]; // 14 jam, 08–22
  peakHour: string;
};

/** Slide 21 — Store IN per jam per hari (urut kalender). */
export const DAYS: DayRow[] = [
  { key: "tue", dow: "Tue", hari: "Selasa", date: "10 Nov", period: "weekday", total: 9_316,
    hourly: [194, 352, 499, 526, 586, 710, 711, 748, 726, 761, 819, 958, 1_037, 689], peakHour: "20–21" },
  { key: "wed", dow: "Wed", hari: "Rabu", date: "11 Nov", period: "weekday", total: 8_978,
    hourly: [243, 281, 350, 466, 562, 782, 798, 705, 812, 827, 772, 869, 889, 622], peakHour: "20–21" },
  { key: "thu", dow: "Thu", hari: "Kamis", date: "12 Nov", period: "weekday", total: 9_634,
    hourly: [254, 351, 408, 568, 619, 789, 793, 789, 886, 815, 873, 858, 994, 637], peakHour: "20–21" },
  { key: "fri", dow: "Fri", hari: "Jumat", date: "13 Nov", period: "weekend", total: 11_943,
    hourly: [286, 345, 484, 456, 810, 930, 836, 988, 1_071, 1_080, 965, 1_047, 1_460, 1_185], peakHour: "20–21" },
  { key: "sat", dow: "Sat", hari: "Sabtu", date: "14 Nov", period: "weekend", total: 17_604,
    hourly: [299, 462, 690, 923, 1_061, 1_333, 1_462, 1_583, 1_742, 1_456, 1_434, 1_766, 1_851, 1_542], peakHour: "20–21" },
  { key: "sun", dow: "Sun", hari: "Minggu", date: "15 Nov", period: "weekend", total: 19_087,
    hourly: [326, 571, 886, 1_041, 1_243, 1_699, 2_003, 1_858, 1_933, 1_778, 1_455, 1_553, 1_659, 1_082], peakHour: "14–15" },
  { key: "mon", dow: "Mon", hari: "Senin", date: "16 Nov", period: "weekday", total: 9_556,
    hourly: [278, 293, 463, 458, 603, 690, 843, 769, 748, 780, 886, 1_071, 963, 711], peakHour: "19–20" },
];

export type AisleRow = {
  rank: number; // rank gabungan
  name: string;
  combined: { share: number; count: number | null };
  weekday: { share: number | null; count: number | null; rank: number | null };
  weekend: { share: number | null; count: number | null; rank: number | null };
  busierOn: "Weekdays" | "Weekend" | "About the same" | null;
};

/** Slide 22–23 — Top 10 aisle + Cereal & Milk (#12, disebut di key action). */
export const AISLES: AisleRow[] = [
  { rank: 1, name: "Cold Beverage & Cut Fruit", combined: { share: 11.95, count: 95_411 },
    weekday: { share: 12.7, count: 44_279, rank: 1 }, weekend: { share: 11.37, count: 51_132, rank: 1 }, busierOn: "Weekdays" },
  { rank: 2, name: "Dairy", combined: { share: 9.92, count: 79_163 },
    weekday: { share: 9.78, count: 34_088, rank: 2 }, weekend: { share: 10.02, count: 45_075, rank: 2 }, busierOn: "Weekend" },
  { rank: 3, name: "Premium & Import Fruits", combined: { share: 4.29, count: 34_244 },
    weekday: { share: 4.59, count: 15_994, rank: 3 }, weekend: { share: 4.06, count: 18_250, rank: 3 }, busierOn: "Weekdays" },
  { rank: 4, name: "Chilled Food", combined: { share: 4.07, count: 32_514 },
    weekday: { share: 4.34, count: 15_118, rank: 4 }, weekend: { share: 3.87, count: 17_396, rank: 4 }, busierOn: "Weekdays" },
  { rank: 5, name: "Chilled Vegetable", combined: { share: 3.71, count: 29_624 },
    weekday: { share: 3.81, count: 13_270, rank: 6 }, weekend: { share: 3.64, count: 16_354, rank: 5 }, busierOn: "Weekdays" },
  { rank: 6, name: "Fresh Fruit 2", combined: { share: 3.59, count: 28_653 },
    weekday: { share: 3.87, count: 13_502, rank: 5 }, weekend: { share: 3.37, count: 15_151, rank: 6 }, busierOn: "Weekdays" },
  { rank: 7, name: "Vegetable 3 & Fresh Fruit 1", combined: { share: 2.91, count: 23_244 },
    weekday: { share: 2.88, count: 10_029, rank: 7 }, weekend: { share: 2.94, count: 13_215, rank: 7 }, busierOn: "About the same" },
  { rank: 8, name: "Sweet Potato", combined: { share: 2.69, count: 21_511 },
    weekday: { share: 2.74, count: 9_546, rank: 8 }, weekend: { share: 2.66, count: 11_965, rank: 8 }, busierOn: "About the same" },
  { rank: 9, name: "Fresh Fruit 3", combined: { share: 2.63, count: 21_030 },
    weekday: { share: 2.69, count: 9_363, rank: 9 }, weekend: { share: 2.59, count: 11_667, rank: 9 }, busierOn: "Weekdays" },
  { rank: 10, name: "Fish", combined: { share: 2.57, count: 20_519 },
    weekday: { share: 2.64, count: 9_186, rank: 10 }, weekend: { share: 2.52, count: 11_333, rank: 10 }, busierOn: "Weekdays" },
  { rank: 12, name: "Cereal & Milk", combined: { share: 2.09, count: null },
    weekday: { share: null, count: null, rank: null }, weekend: { share: null, count: null, rank: null }, busierOn: null },
];

export const TOP10_TOTAL = {
  combined: { share: 48.3, count: 385_913 },
  weekday: { share: 50.0, count: 174_375 },
  weekend: { share: 47.0, count: 211_538 },
};

export const TOP3 = { share: 26.2, count: 208_818 };

export type Insight = { id: string; slide: number; headline: string; action: string; note?: string };

/** Judul & "Key action taken" per slide (diterjemahkan). */
export const SLIDE_INSIGHTS: Insight[] = [
  { id: "summary", slide: 2, headline: "Fri–Sun membawa 56% traffic; Cold Beverage & Cut Fruit adalah aisle teratas",
    action: "Jadikan Cold Beverage & Cut Fruit aisle prioritas, dan jalankan aktivasi Jumat–Minggu 13:00–21:00 serta Senin–Kamis 19:00–21:00." },
  { id: "daily", slide: 3, headline: "Fri–Sun memikul 56% minggu ini; Sabtu dan Minggu ±2x hari Mon–Thu",
    action: "Pusatkan promosi, sampling, dan merchandiser tambahan Mayora dari Jumat sampai Minggu, mulai menanjak sejak Jumat sore." },
  { id: "hourly", slide: 4, headline: "Kedua periode memuncak di 20–21; Fri–Sun punya puncak kedua di sore 16–17",
    action: "Restock sebelum 13:00 (Mon–Thu) dan 12:00 (Fri–Sun); promotor 19:00–21:00 Mon–Thu, dan 13:00–21:00 Fri–Sun dengan tambahan di 16–17 dan 20–21." },
  { id: "dayhour", slide: 5, headline: "20–21 adalah puncak di 5 dari 7 hari; Minggu memuncak 14–15, Senin 19–20",
    action: "Sesuaikan shift promotor dengan puncak tiap hari: 20:00–21:00 Selasa–Sabtu, 19:00–21:00 Senin, dan 14:00–17:00 Minggu." },
  { id: "aisles", slide: 6, headline: "Cold Beverage & Cut Fruit adalah aisle teratas di setiap periode",
    action: "Pindahkan promosi susu Mayora seperti Collagena ke aisle Dairy (#2, 9,92%), yang menarik 4,7x traffic Cereal & Milk (#12, 2,09%).",
    note: "Traffic aisle bukan traffic toko. Pembelanja bolak-balik antar aisle dan dihitung di setiap garis aisle yang dilewati, sehingga crossing aisle (798.261) ±9x store entry (86.118)." },
  { id: "stability", slide: 7, headline: "Top 10 stabil sepanjang minggu; Dairy satu-satunya aisle yang lebih ramai di Fri–Sun",
    action: "Pertahankan satu rencana aisle sepanjang minggu, dan jadwalkan dorongan Collagena di Dairy pada Fri–Sun, saat share Dairy naik ke 10,02%." },
  { id: "map", slide: 8, headline: "Tiga aisle yang sama memimpin di setiap periode: inspeksi mereka lebih dulu",
    action: "Telusuri rute Cold Beverage → Dairy → Premium Fruits pada puncak 20:00–21:00 (plus 16:00 di Fri–Sun) untuk cek visibilitas display, stok, dan halangan." },
];

export type Recommendation = {
  no: number;
  title: string;
  body: string;
  icon: string;
  link: string;
};

/** Slide 9 — rekomendasi. */
export const RECOMMENDATIONS: Recommendation[] = [
  { no: 1, title: "Jadikan Cold Beverage & Cut Fruit hero aisle", icon: "bi-star-fill", link: "/peta-aisle?aisle=Cold%20Beverage%20%26%20Cut%20Fruit",
    body: "Cek visibilitas, stok, dan halangan di sana lebih dulu, dan gunakan sebagai titik peluncuran aktivasi Mayora baru." },
  { no: 2, title: "Pindahkan promosi susu Mayora ke Dairy", icon: "bi-cup-straw", link: "/peta-aisle?aisle=Dairy",
    body: "Tempatkan Collagena dan promosi susu Mayora lainnya di Dairy (4,7x Cereal & Milk), dorong paling kuat di Fri–Sun saat share Dairy memuncak." },
  { no: 3, title: "Atur aktivitas mengikuti jam puncak", icon: "bi-clock-history", link: "/jam-sibuk",
    body: "Restock sebelum 13:00 (Mon–Thu) dan 12:00 (Fri–Sun); promotor 19:00–21:00 Mon–Thu dan 13:00–21:00 Fri–Sun." },
  { no: 4, title: "Pilot dulu, lalu ukur dengan data penjualan", icon: "bi-clipboard-data", link: "/rekomendasi",
    body: "Uji tiap perubahan beberapa minggu dan cocokkan dengan data penjualan atau konversi, yang tidak termasuk dalam laporan ini." },
];

export const FIRST_STEP =
  "Langkah pertama: inspeksi Cold Beverage & Cut Fruit dan Dairy pada puncak 20:00 Jumat ini, dan brief toko soal pemindahan Collagena ke Dairy.";

export const DISCLAIMER =
  "Rekomendasi hanya berdasarkan traffic; konfirmasi dengan data penjualan sebelum perubahan permanen.";

/** Jendela aktivitas yang direkomendasikan (slide 4, 5, 9) — dipakai di planner. */
export const ACTIVITY_WINDOWS = {
  promoter: {
    weekday: ["19–20", "20–21"],
    weekend: ["13–14", "14–15", "15–16", "16–17", "17–18", "18–19", "19–20", "20–21"],
  },
  extraCover: { weekend: ["16–17", "20–21"] },
  restockBefore: { weekday: "13:00", weekend: "12:00" },
  perDayPeak: {
    tue: ["20–21"], wed: ["20–21"], thu: ["20–21"], fri: ["20–21"], sat: ["20–21"],
    mon: ["19–20", "20–21"], sun: ["14–15", "15–16", "16–17"],
  } as Record<string, string[]>,
};
