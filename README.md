# Ider

Aplikasi sales lapangan untuk sistem titip di toko: peta toko berwarna, hitung barang sisa, tagihan otomatis, nota ke WhatsApp, foto toko dengan lokasi otomatis, dan rekaman percakapan yang bisa diubah jadi teks dan ringkasan.

Spesifikasi lengkap ada di Project "app sales lapangan" (`spesifikasi-aplikasi-sales-titip`). Desain layar ada di canvas "Desain UI Ider".

## Isi

- React 19 + TypeScript + Vite + Tailwind 4, dibungkus Capacitor 8 jadi APK Android
- Data lokal di HP (Dexie / IndexedDB), jalan tanpa sinyal
- `src/lib/hitung.ts` dan `src/lib/status.ts`: rumus titip, tagihan, status warna toko (ada tes: `npm test`)
- `src/index.css`: token desain (warna, huruf). Ubah di sini, jangan di komponen
- `worker/`: server kecil Cloudflare untuk transkrip (Whisper) dan ringkasan (Claude)

## Versi web (disarankan untuk dipakai sekarang)

Setiap push ke `main` membangun dan memasang web app ke GitHub Pages (`.github/workflows/pages.yml`). Aktifkan sekali: repo Settings → Pages → Source: **GitHub Actions**. Alamatnya `https://<akun>.github.io/Ider/`.

Di HP, buka alamat itu di Chrome lalu menu ⋮ → **Pasang aplikasi** / **Tambahkan ke layar utama**. Setelah dibuka sekali, aplikasi jalan tanpa sinyal. Data tersimpan di browser HP itu (IndexedDB), jadi **buat cadangan rutin** di menu Akun.

## Menjalankan di komputer

```bash
npm install
npm run dev        # buka di Chrome, mode HP (F12 → ikon HP)
npm test
```

## Membuat APK

Manual lewat GitHub Actions (`.github/workflows/apk.yml`): tab Actions → Build APK → Run workflow. Hasilnya ada di tab Actions → run terbaru → Artifacts → `ider-debug-apk`. APK debug bisa langsung dipasang di HP (izinkan pasang dari sumber lain).

Variabel opsional (Settings → Secrets and variables → Actions → Variables):

| Nama | Isi |
| --- | --- |
| `VITE_TILE_URL` | alamat tile peta, mis. `https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key=KUNCI` |
| `VITE_TILE_ATTRIBUTION` | teks hak cipta peta dari penyedia |
| `VITE_AI_URL` | alamat Worker (lihat di bawah) |

Semuanya juga bisa diisi langsung di aplikasi (menu Akun).

Secara lokal: `npm run sync` lalu buka folder `android/` di Android Studio.

## Peta

Server tile resmi OpenStreetMap (`tile.openstreetmap.org`) tidak boleh dipakai untuk aplikasi seperti ini. Pakai MapTiler, Stadia, atau server tile sendiri. Perhatikan ketentuan paket gratis masing-masing, banyak yang hanya untuk non-komersial.

## Rekaman, transkrip, ringkasan

1. Rekaman dibuat dari layar kunjungan atau detail toko. Pemilik toko harus diberi tahu dan setuju (ada kotak centang wajib). Selama merekam ada pita merah di atas layar.
2. Transkrip dan ringkasan lewat Worker milik sendiri:

```bash
cd worker
npx wrangler login
npx wrangler secret put IDER_TOKEN          # kata sandi bebas
npx wrangler secret put ANTHROPIC_API_KEY   # kunci API Anthropic
npx wrangler deploy
```

Lalu isi alamat Worker dan kata sandi di Ider → Akun → Transkrip & ringkasan.

Catatan: rekaman memakai plugin `capacitor-voice-recorder`. Android bisa menghentikan mikrofon saat aplikasi di latar belakang atau layar mati. Uji di HP sales sebelum diandalkan. Kalau terbukti putus, perlu foreground service dengan notifikasi tetap.

## Belum ada

- Cadangan otomatis ke Google Drive (sementara: cadangan manual di Akun)
- Mode gelap, ikon aplikasi khusus
- Mengganti atau menambah produk titipan di toko yang sudah berjalan (isi ulang hanya sesuai yang laku)
