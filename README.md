# Ider

Aplikasi sales lapangan untuk sistem titip di toko: peta toko berwarna, hitung barang sisa, tagihan otomatis, nota ke WhatsApp, foto toko dengan lokasi otomatis, catatan kunjungan, rekaman suara yang bisa ditranskrip lewat Gemini, dan cadangan otomatis ke Google Drive.

Spesifikasi lengkap ada di Project "app sales lapangan" (`spesifikasi-aplikasi-sales-titip`). Desain layar ada di canvas "Desain UI Ider".

## Isi

- React 19 + TypeScript + Vite + Tailwind 4, dibungkus Capacitor 8 jadi APK Android
- Data lokal di HP (Dexie / IndexedDB), jalan tanpa sinyal
- `src/lib/hitung.ts` dan `src/lib/status.ts`: rumus titip, tagihan, status warna toko (ada tes: `npm test`)
- `src/index.css`: token desain (warna, huruf, mode terang/gelap). Ubah di sini, jangan di komponen
- `src/lib/perekam.ts`, `android/app/src/main/java/id/ider/app/RekamService.java`: perekam suara (APK tetap merekam saat layar mati)
- `src/lib/gemini.ts`: kirim rekaman ke aplikasi Gemini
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

## Catatan kunjungan

Catatan bisa ditulis dari tombol **+ → Tulis catatan** (lalu pilih tokonya, atau Nanti saja), dari halaman toko (**Tulis catatan**), dan di layar Bayar / Titipan pertama. Untuk bicara, pakai ikon mikrofon di keyboard HP. Catatan tidak ikut ke nota.

Di halaman toko, bagian **Catatan & rekaman** menampilkan semua catatan dan rekaman toko itu, terbaru di atas, masing-masing dengan hari, tanggal, dan jam. Ketuk satu untuk membukanya (salin, pindah toko, hapus; rekaman bisa diputar dan dikirim ke Gemini). Catatan terbaru juga tampil di kartu toko pada peta. Catatan dan rekaman yang belum dimasukkan ke toko muncul di Beranda.

## Rekaman suara dan Gemini

Tombol **+** di kanan bawah (Hari ini, Peta, Toko) berisi **Mulai merekam**, **Tulis catatan**, dan **Tambah toko baru**.

1. Mulai merekam: centang pernyataan bahwa orang yang direkam sudah tahu dan setuju, lalu Mulai. Selama merekam ada pita merah di atas layar (Jeda/Lanjut, Selesai).
2. Selesai: pilih toko tempat rekaman disimpan (toko terdekat di atas bila GPS aktif), atau **Nanti saja**. Rekaman yang belum masuk toko muncul di Beranda.
3. Di Detail toko, tombol **Transkrip dengan Gemini** mengirim rekaman ke aplikasi Gemini sebagai lampiran, dengan perintah transkrip + kesimpulan. Perintahnya juga disalin ke papan klip.

Rinciannya:

- **APK**: merekam lewat layanan latar depan Android (`RekamService`), jadi tetap jalan saat layar mati; ada notifikasi "Ider sedang merekam". Hasilnya M4A (AAC). Tombol Gemini membuka aplikasi Gemini langsung (`com.google.android.apps.bard`); bila Gemini tidak menerima, muncul daftar aplikasi.
- **Web**: MediaRecorder di browser. Chrome di Android bisa memutus mikrofon saat layar mati atau pindah aplikasi, jadi tidak dijamin. Saat dikirim ke Gemini, rekaman WebM/Opus diubah dulu ke WAV 16 kHz (`src/lib/wav.ts`), lalu dibagikan lewat layar berbagi (pilih Gemini). Bila browser tidak bisa berbagi berkas, rekaman diunduh dan Gemini dibuka.
- Gemini versi gratis hanya bisa memproses rekaman sampai **10 menit**.
- Hasil Gemini tidak kembali otomatis ke Ider; salin lalu tempel di catatan toko bila perlu.

## Cadangan Google Drive

Versi web bisa mencadangkan otomatis ke Google Drive milik sales sendiri. Di APK fitur ini tidak bisa (Google melarang masuk akun di dalam WebView), jadi di APK pakai **Buat cadangan** lalu pilih Drive di layar berbagi.

Cara kerja:

- Folder **Ider cadangan** di Drive, satu berkas JSON per hari, 14 berkas terakhir disimpan. Sebelum memulihkan, keadaan saat itu disimpan dulu sebagai berkas "sebelum pulih".
- Foto toko dan rekaman diunggah **sekali** sebagai berkas terpisah (`foto-toko-…`, `rekaman-…`); berkas JSON harian hanya berisi rujukannya, jadi cadangan tetap kecil dan hemat kuota. Saat dipulihkan, foto dan rekaman diunduh kembali.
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

## Nota, pembayaran, dan jatuh tempo

- Di layar Bayar: **Lunas / Dicicil / Belum dibayar**, metode tunai atau transfer, **jatuh tempo** sisa piutang (bawaan: jadwal kunjungan berikutnya; bisa 1 minggu, 1 bulan, atau tanggal bebas), **catatan di nota** (tercetak, dibaca pemilik toko), dan catatan pribadi (tidak tercetak).
- Nota menampilkan label status, pembayaran saat kunjungan, setiap **cicilan susulan**, sisa piutang, jatuh tempo, dan catatan.
- Setelah nota dibuat masih bisa: **Catat pembayaran** (sebagian atau lunasi), ubah **jatuh tempo**, ubah **catatan**, dan **batalkan** pembayaran yang salah catat. Pembayaran dan jatuh tempo hanya bisa diubah di nota terbaru toko, karena sisa nota lama sudah dibawa ke nota berikutnya.

## Penilaian toko (wajib dijaga setiap pembaruan)

Status toko (warna penanda dan label) dihitung di `src/lib/status.ts`:

- **Prospek**: belum pernah ada kunjungan.
- **Telat bayar**: piutang > 0 dan sudah lewat jatuh tempo. Jatuh tempo berlaku sampai akhir hari itu (23.59), jadi telat dihitung mulai besoknya.
- **Bermasalah** (merah): telat > 14 hari, atau retur ≥ 30% pada kunjungan terakhir.
- **Perhatian** (kuning): telat ≥ 1 hari, atau laku < 30% pada kunjungan terakhir.
- **Lancar** (hijau): selain itu.

Status nota (`statusNota` di `src/lib/hitung.ts`): Lunas, Dicicil, Belum dibayar, Sisa dibawa (nota lama yang sisanya sudah masuk nota berikutnya), atau Tidak ada tagihan. Cicilan mengurangi piutang toko; lunas menghapus jatuh tempo (toko tidak lagi dinilai telat); membatalkan pembayaran mengembalikan piutang dan jatuh tempo.

Setiap fitur baru yang menyentuh kunjungan, stok, piutang, pembayaran, atau jatuh tempo wajib:

1. memperbarui `piutang`, `jatuhTempo`, `kunjunganTerakhir`, `lakuTerakhir`, `returTerakhir` toko di **satu transaksi** database;
2. menambah kasus uji di `src/lib/logic.test.ts` untuk perilaku barunya;
3. lolos `npm test`. GitHub Actions menjalankan tes sebelum membangun web dan APK, jadi build gagal bila penilaian rusak.

## Titip ulang

Di layar Bayar ada dua pilihan: **Sesuai yang laku** (isi lagi sebanyak yang terjual) atau **Atur sendiri** (jumlah per produk bebas, termasuk mulai menitip produk yang belum ada di toko itu, atau tidak mengisi lagi produk yang mau diganti). Barang bagus yang tersisa tetap di toko sampai laku; barang rusak atau kedaluwarsa dicatat di langkah Hitung barang.

## Belum ada

- Cadangan otomatis Drive di APK (di APK: cadangan manual lewat layar berbagi)
- Menarik barang bagus yang belum laku dari toko (selain rusak/kedaluwarsa)
- APK rilis bertanda tangan untuk Play Store (sekarang APK debug)
