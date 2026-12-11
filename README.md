# Mayora Shopper Analytics — Store Traffic & Aisle Insights (AEON BSD)

Dashboard interaktif berbasis **Next.js 15 (App Router) + AdminLTE v4** yang menerjemahkan bagian
*Store Traffic & Aisle Insights* (slide 17–25) dari deck **Steering Committee Mayora – Shopper Analytics, 20 Nov 2026**.
Periode data: 10–16 Nov 2026, 08:00–22:00 WIB (Weekday = Mon–Thu, Weekend = Fri–Sun).

## Halaman
| Route | Isi |
|---|---|
| `/` | Ringkasan eksekutif: bottom line, KPI, traffic harian, mini-peta top 3, profil per jam, 4 rekomendasi |
| `/peta-aisle` | **Floorplan interaktif**: heatmap share aisle per periode, zoom/pan, klik aisle → detail, tur insight top 3, rute inspeksi, putar traffic per jam di pintu masuk, layer (rak, kasir, pintu) |
| `/traffic-harian` | Store IN harian, komposisi Mon–Thu vs Fri–Sun, profil per jam tiap hari, tabel |
| `/jam-sibuk` | Kurva per jam Mon–Thu vs Fri–Sun (rata-rata/hari, % periode, total), jendela promotor, heatmap hari × jam |
| `/ranking-aisle` | Dumbbell top 10 (Mon–Thu vs Fri–Sun), konsentrasi traffic, pergeseran rank, tabel |
| `/rekomendasi` | Rekomendasi + bukti, planner shift promotor per hari, jadwal mingguan, checklist eksekusi |

Filter **Periode** (Mon–Thu / Fri–Sun / Gabungan) di header berlaku global. Tema terang/gelap tersedia.

## Menjalankan
```bash
npm install
npm run dev      # http://localhost:3000
npm run build && npm start
```

## Deploy ke Vercel
Push folder ini ke repo Git lalu *Import Project* di Vercel (framework terdeteksi otomatis sebagai Next.js),
atau `npx vercel` dari folder ini. Tidak ada environment variable yang dibutuhkan; semua halaman statis.

## Sumber data
- `src/data/insights.ts` — semua angka disalin dari slide 17–25 (store IN per hari/jam, top 10 aisle, key action).
  Aisle di luar top 10 tidak dirinci di laporan, sehingga ditampilkan abu-abu di peta.
- `src/data/floorplan-geometry.json` — poligon rak per aisle (hull + rak), pintu masuk & kasir, dari
  `reference/core_roi_areas`, `core_aisles`, `core_aisle_shelves` (export `mayora_aeon_bsd_nov2026_16`), dalam koordinat piksel floorplan 3750×3368.
- `public/floorplan-aeon-bsd.webp` — floorplan AEON BSD (`configs/geometry/floorplan.png`), grayscale agar heatmap menonjol.

Catatan: rekomendasi berbasis traffic saja; konfirmasi dengan data penjualan sebelum perubahan permanen.

## CI/CD
- **CI (GitHub Actions)** — `.github/workflows/ci.yml` menjalankan `npm ci` + `npm run build` (termasuk type-check) di setiap push/PR ke `main`.
- **CD (Vercel Git Integration)** — project Vercel yang terhubung ke repo ini otomatis men-deploy setiap push ke `main` ke production, dan setiap PR/branch lain ke preview URL.

## Login (proteksi password)
Semua halaman dan aset dashboard dikunci oleh `src/middleware.ts`; tanpa sesi valid pengunjung diarahkan ke `/login`.

| Env var | Wajib | Keterangan |
|---|---|---|
| `DASHBOARD_PASSWORD` | ya | Password untuk masuk. Tanpa ini login ditolak (fail-closed). |
| `AUTH_SECRET` | disarankan | String acak panjang untuk menandatangani cookie sesi (`openssl rand -hex 32`). |

- Lokal: isi di `.env.local` (tidak ikut di-commit).
- Vercel: *Project → Settings → Environment Variables*, lalu **Redeploy**.
- Sesi berlaku 7 hari (cookie httpOnly). Mengganti password/secret otomatis mengeluarkan semua sesi lama. Tombol keluar ada di header.

## Mode "Pergerakan orang" (Peta Aisle)
- Sumber: `shopper_events_2026-11-16.parquet` (export `mayora_aeon_bsd_nov2026_16`), hanya baris `data_source = Measured` (1.343.069 dari 1.355.763 baris), 08:00–22:00 WIB.
- Posisi = titik kaki pengunjung di denah (meter × 31,45 px/m dari `cameras_export.json`), diringkas per 10 detik (posisi terakhir tiap `visitor_id`), lalu dianimasikan dengan interpolasi antar frame.
- File: `public/people/2026-11-16_HH.bin` (biner per jam) + `2026-11-16_meta.json`; dibuat oleh skrip ekspor Python dari parquet.
- Warna titik mengikuti kolom `action`: Lewat / Berhenti / Ambil produk.
- Catatan: satu orang bisa tercatat dengan >1 `visitor_id` (ID dipecah saat tracking terputus), jadi jumlah titik adalah ID terdeteksi, bukan hitungan unik orang.
