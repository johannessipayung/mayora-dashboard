# Mayora Shopper Analytics — Store Traffic & Aisle Insights (AEON BSD)

Dashboard interaktif berbasis **Next.js 15 (App Router) + AdminLTE v4** yang menerjemahkan bagian
*Store Traffic & Aisle Insights* (slide 17–25) dari deck **Steering Committee Mayora – Shopper Analytics, 20 Nov 2026**.
Periode data: 10–16 Nov 2026, 08:00–22:00 WIB (Weekday = Mon–Thu, Weekend = Fri–Sun).

## Halaman
| Route | Isi |
|---|---|
| `/` | Dialihkan ke `/peta-aisle` |
| `/peta-aisle` | **Floorplan interaktif**: heatmap share aisle per periode, zoom/pan, klik aisle → detail, tur insight top 3, rute inspeksi, putar traffic per jam di pintu masuk, layer (rak, kasir, pintu) |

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

## Mode peta (Peta Aisle)
Tiga mode di toolbar: **Heatmap aisle**, **Pergerakan orang**, **Titik berdiri**.

### Pergerakan orang (16 Nov 2026)
- Sumber: `shopper_events_2026-11-16.parquet` (export `mayora_aeon_bsd_nov2026_16`), baris `data_source = Measured`, 08:00–22:00 WIB.
- Tiap `visitor_id` tampil dari deteksi pertama sampai terakhir. Posisi (meter × 31,45 px/m dari `cameras_export.json`) diringkas per 2 detik (median), dihaluskan (median bergulir 3).
- Potongan lintasan yang memotong rak dirutekan lewat lorong: jalur terpendek di grid walkable 0,25 m (rak dari `floorplan-geometry.json`, diperlebar 4 px). Posisi yang jatuh di tepi rak digeser ke sel lorong terdekat.
- File: `public/people/tracks_2026-11-16_HH.bin` (format `TRK2`, berisi semua lintasan yang beririsan dengan jam itu) + `tracks_2026-11-16_meta.json`.
- Catatan: satu orang bisa tercatat dengan >1 `visitor_id` (ID dipecah saat tracking terputus).
- Klik satu titik → seluruh lintasan ID itu digambar (○ masuk, ■ terakhir terdeteksi, titik berhenti/ambil), beserta jam, lama, jarak, detik berhenti/ambil, dan rak Mayora yang dilalui (±1,2 m dari tepi rak). Lintasan diambil dari file jam aktif (jendela ±4,5 jam), jadi yang sangat panjang bisa terpotong.

### Titik berdiri (16–30 Nov 2026)
- Sumber: shopper_events 16 Nov + `mayora_aeon_bsd_nov2026_17-30`, baris `Measured`, aksi Stop/Take, 08:00–22:00.
- 1 titik = 1 `visitor_id` yang berdiri di satu lokasi (sel 0,5 m), digambar di posisi rata-ratanya. Filter: tanggal, Berhenti/Ambil produk, jam.
- File: `public/standing/YYYY-MM-DD.bin` (format `STD1`) + `meta.json`. 23–24 Nov punya porsi baris estimasi tinggi (10–23%) yang tidak digambar.
- Hanya 16 Nov yang masuk periode laporan (10–16 Nov).

### Rak Mayora
- 41 rak dari `core_roi_area_categories` × `core_mayora_categories` (Biscuits, Snacks, Beverages, Home Care), poligon dari `core_roi_areas` → `src/data/mayora-shelves.json`.
- Statistik per rak per tanggal (16–30 Nov): ID pengunjung unik yang tercatat di rak itu (lewat), yang `Stop` (berhenti), yang `Take` (ambil), dan median `time_at_shelf_seconds` untuk Stop; baris `Measured`, 08–22 WIB.
- Layer "Rak Mayora" (menu Layer) + tab "Rak Mayora" di panel samping: pilih tanggal (sama dengan tanggal Titik berdiri; mode Pergerakan terkunci 16 Nov), filter kategori, cari, urutkan, klik untuk zoom.
- **Indeks berhenti** = rasio berhenti rak ÷ median rasio berhenti semua rak toko (≥50 ID lewat) di tanggal yang sama (`src/data/shelf-benchmark.json`). Dipakai karena rasio mentah se-toko berubah besar antar hari (median 11–22%). Rak dengan lewat < 30 tidak dinilai.
- Detail rak: funnel Lewat → Berhenti → Ambil, posisi vs rata-rata kategori Mayora dan median toko, tren indeks 16–30 Nov, tanda "banyak dilewati tapi jarang disinggahi", dan tabel banding dua tanggal.
- Warna rak di peta: Merah (default), Indeks (sekuensial), atau Perubahan vs tanggal banding (diverging oranye = turun, ungu = naik).

### Alur belanja (28–29 Nov 2026)
- Sumber: `mayora_aeon_bsd_nov2026_28_29/core_events/core_shopper_paths_*.parquet` — urutan rak per `person_id` (+ dwell, gender, kelompok usia). Hanya kunjungan rak ≥3 dtk; kunjungan berurutan di rak yang sama digabung. Rak & lorong dari `core_roi_areas` (shelf) + `core_aisle_shelves`.
- File: `public/flow/shelves.json` + `paths_YYYY-MM-DD.bin.gz` (format `PTH1`, gzip, didekompres di browser).
- Semua statistik dihitung di browser, jadi filter langsung berlaku: tanggal, gender, usia, rentang jam, minimal singgah (≥3/10/30 dtk), arah alur, fokus Mayora.
- Tanpa rak terpilih: warna rak = orang singgah, partikel = 30 perpindahan rak→rak terbanyak (jarak >±5 m).
- Klik rak: partikel "datang dari" (oranye) dan "lalu ke" (biru), KPI singgah/median/rak pertama-terakhir, posisi dalam perjalanan, demografi vs semua pembeli (klik untuk filter), jam singgah (klik untuk filter jam), silang ke rak Mayora, jejak eksplorasi.
- Replay: putar perjalanan satu pembeli acak (rak demi rak, lingkaran = lama singgah), bisa di-scrub, kecepatan 10/30/90×.
  - Awal = rak pertama yang tercatat; akhir = rak terakhir yang tercatat (setelahnya tidak terdeteksi lagi). Kasir/pintu tidak tercatat di core_shopper_paths.
  - Label kelengkapan: **Perjalanan lengkap** (rak pertama ≤10 m dari pintu masuk supermarket dan rak terakhir ≤8 m dari kasir, ≥4 rak), **Awal terpotong**, **Akhir terpotong**, atau **Potongan tengah**. Pada 28 Nov ±10% person_id tergolong lengkap.
  - Opsi "Utamakan perjalanan lengkap saat acak" (default aktif).
- `camera_tracks` (kotak deteksi mentah per kamera) dan `camera_minutes` belum dipakai.

### Panduan, cari cepat & shortcut

- **Kartu Panduan** (pojok kanan bawah peta): 3–4 langkah per mode. Langkah tercentang otomatis saat dilakukan, dan tombol merah menjalankan langkahnya (mis. "Pilih rak teramai", "Putar replay"). Bisa dikecilkan (`G`); pilihan ini tersimpan di browser.
- **Cari cepat** (`⌘K` / `Ctrl+K` / `/`): cari aisle, rak Mayora, rak mana pun di Alur belanja (nama, kategori, atau nomor rak), serta perintah (ganti mode, zoom area, layar penuh).
- **Bantuan** (`?`): arti tiap mode dan daftar shortcut.
- Shortcut: `1`–`4` ganti mode, `Spasi` putar/jeda, `Esc` batalkan pilihan, `F` layar penuh, `+`/`−` zoom, `0` reset zoom.

### Link tampilan
- Mode, tanggal, tanggal banding, rak/kategori Mayora, warna rak, dan aisle terpilih disimpan di URL (`?mode=standing&date=2026-11-28&rak=…`).
