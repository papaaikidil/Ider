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
- `src/config.ts`: kunci MapTiler dan Client ID Google yang ditanam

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

Kunci yang dipakai aplikasi (MapTiler dan Client ID Google) ditanam di `src/config.ts`. Sales tidak mengisi apa pun. Untuk mengganti kunci, ubah file itu lalu push: web dan APK dibangun ulang otomatis. Jangan menaruh rahasia di file itu, karena isinya ikut ke situs publik.

Secara lokal: `npm run sync` lalu buka folder `android/` di Android Studio.

## Peta

Peta dasar dari MapTiler (kunci di `src/config.ts`). Kunci itu terlihat oleh siapa pun yang membuka situs, jadi wajib dibatasi di cloud.maptiler.com → API keys → **Allowed HTTP origins**: `papaaikidil.github.io`, ditambah `localhost` bila APK dipakai (APK membuka peta dari alamat itu).

Server tile resmi OpenStreetMap (`tile.openstreetmap.org`) tidak boleh dipakai untuk aplikasi seperti ini. Paket gratis MapTiler hanya untuk pemakaian non-komersial; kalau Ider dijual, perlu paket berbayar.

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
7. Tanam Client ID di `src/config.ts` (`GOOGLE_CLIENT_ID`), lalu push.
8. Di Ider → Akun → Cadangan data, ketuk **Hubungkan Google Drive**, pilih akun, lalu izinkan. Karena aplikasi masih status Testing, Google menampilkan peringatan "belum diverifikasi": pilih **Lanjutkan**.

Client ID bukan rahasia, aman disimpan di repo.

## Rekaman percakapan (opsional)

Tombol "Rekam percakapan dengan pemilik" ada di layar kunjungan dan detail toko. Pemilik toko harus diberi tahu dan setuju (kotak centang wajib), dan selama merekam ada pita merah di atas layar. Rekaman tersimpan di HP, bisa diputar, dibagikan, dan dihapus. Tidak ada transkrip otomatis: jalur utama mencatat adalah dikte.

Catatan: di APK rekaman memakai plugin `capacitor-voice-recorder`. Android bisa menghentikan mikrofon saat aplikasi di latar belakang atau layar mati.

## Titip ulang

Di layar Bayar ada dua pilihan: **Sesuai yang laku** (isi lagi sebanyak yang terjual) atau **Atur sendiri** (jumlah per produk bebas, termasuk mulai menitip produk yang belum ada di toko itu, atau tidak mengisi lagi produk yang mau diganti). Barang bagus yang tersisa tetap di toko sampai laku; barang rusak atau kedaluwarsa dicatat di langkah Hitung barang.

## Belum ada

- Cadangan otomatis Drive di APK (di APK: cadangan manual lewat layar berbagi)
- Menarik barang bagus yang belum laku dari toko (selain rusak/kedaluwarsa)
- APK rilis bertanda tangan untuk Play Store (sekarang APK debug)
