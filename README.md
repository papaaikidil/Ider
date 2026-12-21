# Ider

Aplikasi sales lapangan untuk sistem titip di toko: peta toko berwarna, hitung barang sisa, tagihan otomatis, nota ke WhatsApp, foto toko dengan lokasi otomatis, catatan kunjungan dengan dikte suara, dan cadangan otomatis ke Google Drive.

Spesifikasi lengkap ada di Project "app sales lapangan" (`spesifikasi-aplikasi-sales-titip`). Desain layar ada di canvas "Desain UI Ider".

## Isi

- React 19 + TypeScript + Vite + Tailwind 4, dibungkus Capacitor 8 jadi APK Android
- Data lokal di HP (Dexie / IndexedDB), jalan tanpa sinyal
- `src/lib/hitung.ts` dan `src/lib/status.ts`: rumus titip, tagihan, status warna toko (ada tes: `npm test`)
- `src/index.css`: token desain (warna, huruf, mode terang/gelap). Ubah di sini, jangan di komponen
- `src/lib/dikte.ts`: dikte suara (Web Speech di browser, plugin pengenal suara di APK)
- `src/lib/drive.ts`: cadangan otomatis ke Google Drive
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
| `VITE_GOOGLE_CLIENT_ID` | Client ID Google untuk cadangan Drive (lihat di bawah) |

Semuanya juga bisa diisi langsung di aplikasi (menu Akun).

Secara lokal: `npm run sync` lalu buka folder `android/` di Android Studio.

## Peta

Server tile resmi OpenStreetMap (`tile.openstreetmap.org`) tidak boleh dipakai untuk aplikasi seperti ini. Pakai MapTiler, Stadia, atau server tile sendiri. Perhatikan ketentuan paket gratis masing-masing, banyak yang hanya untuk non-komersial.

## Catatan kunjungan dan dikte

Di layar Bayar (kunjungan biasa), Titipan pertama, dan Detail toko ada kolom catatan dengan tombol **Dikte**. Sales bicara setelah keluar dari toko, aplikasi menulis. Teks bisa langsung dirapikan dengan mengetik.

- Versi web: Web Speech API di Chrome, bahasa Indonesia. Butuh internet saat mendikte (suara dikenali di server Google). Catatan tersimpan offline seperti data lain.
- APK: plugin `@capacitor-community/speech-recognition` memakai layanan pengenal suara Google di HP. Umumnya juga butuh internet.
- Dikte berhenti sendiri setelah 8 detik tanpa suara.
- Kalau tombol Dikte tidak muncul, ketuk ikon mikrofon di keyboard HP (Gboard).

Catatan tampil di Detail toko (daftar lengkap) dan di kartu toko pada peta (catatan terbaru). Catatan tidak ikut ke nota.

## Cadangan Google Drive

Versi web bisa mencadangkan otomatis ke Google Drive milik sales sendiri. Di APK fitur ini tidak bisa (Google melarang masuk akun di dalam WebView), jadi di APK pakai **Buat cadangan** lalu pilih Drive di layar berbagi.

Cara kerja:

- Folder **Ider cadangan** di Drive, satu berkas per hari, 14 berkas terakhir disimpan. Sebelum memulihkan, keadaan saat itu disimpan dulu sebagai berkas "sebelum pulih".
- Izin yang diminta hanya `drive.file`: Ider hanya bisa melihat berkas yang ia buat sendiri.
- Izin Google berlaku sekitar 1 jam. Selama berlaku, setiap perubahan dicadangkan diam-diam 15 detik kemudian. Setelah habis, jendela Google muncul sekejap saat menekan tombol simpan, lalu cadangan jalan lagi. Kalau ada perubahan yang belum tercadang, Beranda menampilkan "Cadangan Drive menunggu · ketuk".

Atur sekali (sekitar 10 menit, bisa dari HP tapi lebih nyaman di komputer):

1. Buka [console.cloud.google.com](https://console.cloud.google.com), buat proyek baru, mis. `Ider`.
2. Menu **APIs & Services → Library**, cari **Google Drive API**, tekan **Enable**.
3. Menu **Google Auth Platform** (dulu "OAuth consent screen") → **Get started**. Isi nama aplikasi `Ider`, email dukungan, pilih **External**, isi email kontak, setujui, **Create**.
4. **Audience → Test users → Add users**: masukkan email Gmail yang akan dipakai (milik sendiri dan sales lain, maksimal 100). Biarkan status **Testing**.
5. **Data access → Add or remove scopes**: centang `.../auth/drive.file`, **Update**, **Save**.
6. **Clients → Create client**: jenis **Web application**, nama bebas. Di **Authorized JavaScript origins** isi `https://papaaikidil.github.io` (tanpa `/Ider/`, tanpa garis miring di akhir). Untuk uji di komputer tambahkan `http://localhost:5173`. **Create**, lalu salin **Client ID** (berakhiran `.apps.googleusercontent.com`).
7. Tempel Client ID di Ider → Akun → Cadangan data → **Client ID Google**. Supaya tidak perlu ditempel di setiap HP, isi juga sebagai variabel repo `VITE_GOOGLE_CLIENT_ID` (lihat tabel di atas).
8. Ketuk **Hubungkan Google Drive**, pilih akun, lalu izinkan. Karena aplikasi masih status Testing, Google menampilkan peringatan "belum diverifikasi": pilih **Lanjutkan**.

Client ID bukan rahasia, aman disimpan di repo.

## Rekaman percakapan (opsional)

1. Rekaman dibuat dari layar kunjungan atau detail toko (tombol "Rekam percakapan dengan pemilik"). Pemilik toko harus diberi tahu dan setuju (ada kotak centang wajib). Selama merekam ada pita merah di atas layar.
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

Tanpa Worker, rekaman tetap tersimpan dengan status "Belum diproses" dan bisa diproses kapan saja setelah Worker diisi.

## Titip ulang

Di layar Bayar ada dua pilihan: **Sesuai yang laku** (isi lagi sebanyak yang terjual) atau **Atur sendiri** (jumlah per produk bebas, termasuk mulai menitip produk yang belum ada di toko itu, atau tidak mengisi lagi produk yang mau diganti). Barang bagus yang tersisa tetap di toko sampai laku; barang rusak atau kedaluwarsa dicatat di langkah Hitung barang.

## Belum ada

- Cadangan otomatis Drive di APK (di APK: cadangan manual lewat layar berbagi)
- Menarik barang bagus yang belum laku dari toko (selain rusak/kedaluwarsa)
- APK rilis bertanda tangan untuk Play Store (sekarang APK debug)
