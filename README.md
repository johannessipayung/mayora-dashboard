# Mayora Shopper Analytics — Store Traffic & Aisle Insights (AEON BSD)

Dashboard interaktif berbasis **Next.js 15 (App Router) + AdminLTE v4** untuk traffic toko, aisle, rak Mayora, dan alur belanja di AEON BSD.

**Sumber data tunggal:** `~/Downloads/shopper_events_nov10_dec17/ai_shopper_events_YYYY-MM-DD.parquet`
(38 hari, **10 Nov – 17 Des 2026**), hanya baris `data_source = Measured`, 08:00–22:00 WIB. Data lama tidak dipakai lagi.
Semua file data dibangun ulang dengan satu skrip:

```bash
python3 scripts/build_data.py ~/Downloads/shopper_events_nov10_dec17 --only daily,mayora,standing,flow --workers 5
python3 scripts/build_data.py ~/Downloads/shopper_events_nov10_dec17 --only people --dates 2026-12-17   # lintasan (lambat, ±menit/hari)
```

Definisi aksi (ID pengunjung unik per rak): **lewat** = semua ID yang tercatat di rak, **Browsing** = berhenti & melihat-lihat rak (aksi Browsing; **Take digabung ke sini** karena model "ambil produk" belum andal, jadi tidak ditampilkan), **Glance** = hanya melirik sambil jalan (tanpa Browsing). Browsing + Glance + hanya lewat = lewat.
Mon–Thu = Senin–Kamis, Fri–Sun = Jumat–Minggu. **Gender** hanya ditampilkan untuk tanggal **≥ 28 Nov 2026** (sebelumnya disembunyikan).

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

### Heatmap aisle
- `src/data/daily.json` per tanggal: orang masuk toko (garis pintu "Door Entrance …", arah In) total + per jam, dan pengunjung unik per aisle (rak → aisle lewat `public/flow/shelves.json`).
- Share aisle = pengunjung unik aisle ÷ total pengunjung unik semua aisle (rak kasir tidak dihitung), untuk **rentang** (header: semua tanggal atau per minggu) × **periode** (Mon–Thu / Fri–Sun / Gabungan). Warna heatmap memakai rentang min–maks share yang sedang aktif.
- Tur insight, top 3, rute inspeksi, jam puncak, dan panel aisle dihitung otomatis dari pilihan itu (`src/lib/traffic.ts`).

### Pergerakan orang
- Tiap `visitor_id` tampil dari deteksi pertama sampai terakhir, posisi diringkas per 2 detik dan dirutekan lewat lorong (grid 0,25 m).
- File: `public/people/tracks_YYYY-MM-DD_HH.bin.gz` (format `TRK2`, gzip) + `tracks_YYYY-MM-DD_meta.json`; daftar tanggal di `public/people/dates.json`.

### Titik berdiri
- 1 titik = 1 `visitor_id` yang browsing (oranye) atau glance (biru) di satu lokasi (sel 0,5 m); bila keduanya, dihitung browsing. Glance digambar di atas agar tidak tertutup. Filter: tanggal (38 hari), Browsing/Glance, jam.
- File: `public/standing/YYYY-MM-DD.bin` (format `STD1`) + `meta.json`.

### Rak Mayora
- 41 rak (`src/data/mayora-shelves.json`), statistik per rak per tanggal: lewat, browsing, glance, median lama browsing. Ditampilkan sebagai batang komposisi Browsing / Glance / Hanya lewat.
- **Indeks browsing** = rasio browsing rak ÷ median rasio browsing semua rak toko (≥50 ID lewat) di tanggal yang sama (`src/data/shelf-benchmark.json`). Rak dengan lewat < 30 tidak dinilai.

### Alur belanja
- Urutan rak per `visitor_id` per tanggal (38 hari), hanya kunjungan rak ≥3 dtk; kunjungan berurutan di rak yang sama digabung.
- File: `public/flow/shelves.json` + `paths_YYYY-MM-DD.bin.gz` (format `PTH1`).
- Filter: tanggal, gender (hanya ≥ 28 Nov), usia, jam, minimal singgah, arah alur, fokus Mayora.

### Panduan, cari cepat & shortcut

- **Kartu Panduan** (pojok kanan bawah peta): 3–4 langkah per mode. Langkah tercentang otomatis saat dilakukan, dan tombol merah menjalankan langkahnya (mis. "Pilih rak teramai", "Putar replay"). Bisa dikecilkan (`G`); pilihan ini tersimpan di browser.
- **Cari cepat** (`⌘K` / `Ctrl+K` / `/`): cari aisle, rak Mayora, rak mana pun di Alur belanja (nama, kategori, atau nomor rak), serta perintah (ganti mode, zoom area, layar penuh).
- **Bantuan** (`?`): arti tiap mode dan daftar shortcut.
- Shortcut: `1`–`4` ganti mode, `Spasi` putar/jeda, `Esc` batalkan pilihan, `F` layar penuh, `+`/`−` zoom, `0` reset zoom.

### Link tampilan
- Mode, tanggal, tanggal banding, rak/kategori Mayora, warna rak, dan aisle terpilih disimpan di URL (`?mode=standing&date=2026-12-17&rak=…`).
