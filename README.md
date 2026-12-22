# Ider

Aplikasi sales lapangan untuk sistem titip di toko: peta toko berwarna, nota titip yang ditagih di nota yang sama, tagihan otomatis dari sisa barang, nota bergambar ke WhatsApp, foto toko dengan lokasi otomatis, catatan kunjungan, rekaman suara yang bisa ditranskrip lewat Gemini, dan cadangan otomatis ke Google Drive.

Spesifikasi lengkap ada di Project "app sales lapangan" (`spesifikasi-aplikasi-sales-titip`). Desain layar ada di canvas "Desain UI Ider".

## Isi

- React 19 + TypeScript + Vite + Tailwind 4, dibungkus Capacitor 8 jadi APK Android
- Data lokal di HP (Dexie / IndexedDB), jalan tanpa sinyal
- `src/lib/nota.ts` dan `src/lib/status.ts`: rumus nota (titip, tagih, bayar), angka toko, status warna toko (ada tes: `npm test`)
- `src/lib/hitung.ts`: rumus versi lama, hanya untuk membaca riwayat sebelum v0.4
- `src/index.css`: token desain (warna, huruf, mode terang/gelap). Ubah di sini, jangan di komponen
- `src/lib/perekam.ts`, `android/app/src/main/java/id/ider/app/RekamService.java`: perekam suara (APK tetap merekam saat layar mati)
- `src/lib/gemini.ts`: kirim rekaman ke aplikasi Gemini
- `src/lib/drive.ts`: cadangan otomatis ke Google Drive
- `src/config.ts`: kunci MapTiler dan Client ID Google yang ditanam

## Versi web (disarankan untuk dipakai sekarang)

Setiap push ke `main` membangun dan memasang web app ke GitHub Pages (`.github/workflows/pages.yml`). Aktifkan sekali: repo Settings → Pages → Source: **GitHub Actions**. Alamatnya `https://<akun>.github.io/Ider/`.

Di HP, buka alamat itu di Chrome lalu menu ⋮ → **Pasang aplikasi** / **Tambahkan ke layar utama**. Setelah dibuka sekali, aplikasi jalan tanpa sinyal. Data tersimpan di browser HP itu (IndexedDB), jadi **buat cadangan rutin** di menu Pengaturan.

## Menjalankan di komputer

```bash
npm install
npm run dev        # buka di Chrome, mode HP (F12 → ikon HP)
npm test
```

## Membuat APK

Manual lewat GitHub Actions (`.github/workflows/apk.yml`): tab Actions → Build APK → Run workflow.

- **Unduh APK terbaru:** https://github.com/papaaikidil/Ider/releases/latest/download/Ider.apk (link tetap, tanpa login, tanpa zip).
- APK ditandatangani dengan **kunci tetap** dari secret repo `IDER_KUNCI` (isi: `SANDI:KEYSTORE_BASE64`, alias `ider`). Karena kuncinya selalu sama dan nomor versi naik otomatis (`versionCode` = nomor run), APK baru bisa dipasang di atas yang lama tanpa menghapus data.
- **Jangan kehilangan kunci.** Cadangannya dipegang pemilik (file `IDER_KUNCI rahasia.txt`). Kunci tidak boleh masuk repo (repo publik; `*.keystore`/`*.jks` diabaikan git). Tanpa kunci yang sama, pembaruan harus menghapus aplikasi dulu dan datanya hilang.
- SHA-1 sertifikat: `8B:ED:E4:4F:ED:4E:EF:1B:AD:B7:F5:48:72:00:FA:F0:FD:B0:19:F1` (dibutuhkan bila nanti memakai login Google di APK).
- Bila secret belum ada, workflow membuat APK uji coba (debug) di Artifacts seperti dulu.

Kunci yang dipakai aplikasi (MapTiler dan Client ID Google) ditanam di `src/config.ts`. Sales tidak mengisi apa pun. Untuk mengganti kunci, ubah file itu lalu push: web dan APK dibangun ulang otomatis. Jangan menaruh rahasia di file itu, karena isinya ikut ke situs publik.

Secara lokal: `npm run sync` lalu buka folder `android/` di Android Studio.

## Peta

**Tombol kembali bertingkat** (`src/lib/kembali.ts`): Android dan tombol/gestur kembali browser menutup dulu jendela/menu/mode ubah yang terbuka (`useKembaliMenutup`), baru mundur satu layar; dari tab lain ke Hari ini; dari Hari ini keluar aplikasi. Semua lembar bawah (`Lapisan`) dan jendela toko di Peta bisa **digeser ke bawah** untuk menutup (`useGeserTutup`).

**Foto toko** bisa diganti di halaman toko → Ubah data (kamera atau galeri) atau dihapus. Cadangan Drive mengunggah foto yang baru (`lupakanLampiran`).

**Nama toko di peta**: selalu tampil di bawah penanda. Penanda yang letaknya hampir sama dijajarkan ke samping; nama yang bertabrakan digeser ke bawah (`rapikanNama` di `Peta.tsx`). Saat peta diperkecil jauh (zoom < 13) nama disembunyikan.

**Lokasi sales** (`src/lib/posisi.tsx`) dipantau terus selama aplikasi terbuka (watchPosition, berhenti saat di latar): titik biru + lingkar ketepatan di Peta, tombol **Lokasi saya** di kiri bawah, dan pesan bila izin lokasi ditolak, GPS mati, atau lokasi kurang tepat (izin "lokasi perkiraan" saja).

Peta dasar dari MapTiler (kunci di `src/config.ts`). Tombol **Satelit/Peta** di kiri bawah layar Peta (dan di peta kecil Tambah toko) mengganti ke foto udara + nama jalan (`hybrid-v4`; bila tidak tersedia dicoba format/id lain). Pilihan diingat di HP. Aplikasi memeriksa satu tile percobaan: bila kunci ditolak (403) gambar "Invalid key" tidak ditampilkan, diganti pesan yang menjelaskan cara memperbaikinya. Kunci itu terlihat oleh siapa pun yang membuka situs, jadi wajib dibatasi di cloud.maptiler.com → API keys → **Allowed HTTP origins**: `papaaikidil.github.io`, ditambah `localhost` bila APK dipakai (APK membuka peta dari alamat itu).

Server tile resmi OpenStreetMap (`tile.openstreetmap.org`) tidak boleh dipakai untuk aplikasi seperti ini. Paket gratis MapTiler hanya untuk pemakaian non-komersial; kalau Ider dijual, perlu paket berbayar.

## Catatan kunjungan

Catatan bisa ditulis dari tombol **+ → Tulis catatan** (lalu pilih tokonya, atau Nanti saja), dan dari halaman toko (**Tulis catatan**). Untuk bicara, pakai ikon mikrofon di keyboard HP. Catatan tidak ikut ke nota.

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

Web dan APK sama-sama bisa mencadangkan otomatis ke Google Drive milik sales sendiri.

- **Web**: masuk lewat Google Identity Services (Client ID web di `src/config.ts`). Token ±1 jam; setelah habis diperbarui saat sales menekan tombol simpan.
- **APK**: Google melarang masuk akun lewat jendela web di WebView, jadi APK memakai plugin sendiri `MasukDrive` (`android/app/src/main/java/id/ider/app/MasukDrivePlugin.java`, AuthorizationClient Google Play services). Izin diminta sekali; sesudahnya token diperbarui **diam-diam** tanpa jendela, jadi setiap perubahan dicadangkan sendiri ±15 detik kemudian.
- Syarat APK: di Google Cloud (proyek yang sama dengan Client ID web) ada klien OAuth jenis **Android** dengan nama paket `id.ider.app` dan SHA-1 kunci tanda tangan `8B:ED:E4:4F:ED:4E:EF:1B:AD:B7:F5:48:72:00:FA:F0:FD:B0:19:F1`. Tanpa itu Google menolak (pesan: "belum didaftarkan di Google Cloud").
- Data web dan data APK terpisah (masing-masing perangkat), tapi keduanya bisa memakai folder Drive yang sama untuk memindahkan data lewat Pulihkan.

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
8. Di Ider → Pengaturan → Cadangan data, ketuk **Hubungkan Google Drive**, pilih akun, lalu izinkan. Karena aplikasi masih status Testing, Google menampilkan peringatan "belum diverifikasi": pilih **Lanjutkan**.

Client ID bukan rahasia, aman disimpan di repo.

## Alur nota: titip → tagih → bayar

Semua urusan barang dan uang ada di **nota**. Satu nota = satu titipan dan penagihannya.

1. **Titip barang** (halaman toko, atau tombol utama bila toko belum punya titipan): isi jumlah barang yang ditinggal dan **kapan datang menagih** (tanggal tagih: jarak kunjungan toko, 3 hari, 1 minggu, 1 bulan, atau tanggal bebas). Nota dibuat dengan label **Belum ditagih**. Belum ada tagihan. Tanggal tagih tercetak di nota dan bisa diubah (*Ubah tanggal tagih*). Selama belum ditagih, isi titipan masih bisa diubah atau notanya dihapus.
2. **Tagih nota** (kunjungan berikutnya): tombol utama toko berbunyi *Tagih nota IDR-…*, atau buka nota itu lalu ketuk *Tagih nota ini*. Di layar yang sama:
   - **Hitung sisa barang di rak** (termasuk yang rusak). Laku = dititip − sisa. Tagihan = laku × harga saat dititip. Yang rusak/kedaluwarsa ditarik dan tidak ditagih.
   - **Terima uang**: Lunas, Dicicil, atau Belum dibayar; tunai/transfer; jatuh tempo sisa (bawaan: jadwal kunjungan berikutnya).
   - **Barang yang ditinggal di toko**: bawaan = sisa yang masih bagus. Bisa dibawa pulang sebagian/semua, ditambah barang baru, atau ditambah produk lain. Bila ada yang ditinggal, otomatis jadi **nota titip baru** (tertaut ke nota ini), dengan pilihan **kapan datang menagih lagi**. Jatuh tempo sisa bayar ikut tanggal itu kecuali dipilih sendiri.
   - **Catatan di nota** (tercetak).
3. **Pembayaran berikutnya**: buka nota yang sama → *Catat pembayaran* (sebagian atau lunasi). Jatuh tempo, catatan, dan pembatalan pembayaran juga di nota itu. *Batalkan penagihan* mengembalikan nota ke Belum ditagih bila salah hitung.

Nota dikirim sebagai **gambar** (Kirim gambar nota / Simpan gambar). Isinya: bagian Titipan, bagian Penagihan (titip/sisa/laku/jumlah, barang rusak), pembayaran, sisa, jatuh tempo, dan barang yang dititip lagi.

Label nota (`statusNota` di `src/lib/nota.ts`): Belum ditagih, Lunas, Dicicil, Belum dibayar, Tidak ada yang laku. Nomor nota tidak pernah dipakai ulang, juga setelah nota dihapus.

**Data versi lama** (sebelum v0.4) dipindah otomatis saat aplikasi dibuka: barang di toko jadi satu nota *Belum ditagih*, piutang jadi satu nota *Piutang dari catatan sebelumnya* (jatuh tempo ikut). Kunjungan lama tidak ditampilkan lagi dan tidak dihitung di omset.

## Beranda: jadwal kunjungan

- **Jadwal kunjungan** dengan tab **Hari ini / Besok / Lusa**. Toko masuk jadwal pada tanggal paling awal dari: tanggal tagih nota titipnya, jatuh tempo sisa bayarnya, atau rencana kunjungan yang dijadwalkan sendiri. Jadwal yang terlewat tetap di **Hari ini** dengan tanda *Terlewat N hari*. Tiap toko menulis alasannya (*Tagih titipan Rp …*, *Sisa bayar Rp …*). Toko tanpa titipan dan tanpa sisa bayar dijadwalkan ulang sesuai jarak kunjungan (*Kunjungan rutin*).
- **Jadwalkan kunjungan** sendiri (halaman toko, atau tombol *Jadwal* di popup peta): tanggal + keperluan (mis. *Tawarkan titip barang*). Bisa untuk toko prospek. Muncul di jadwal sebagai *Rencana: …*. Rencana yang tanggalnya sudah tiba otomatis selesai saat titip atau menagih di toko itu; bisa juga ditandai *Selesai* atau dihapus.
- Kartu **Lewat jatuh tempo** dan **Barang di toko** bisa diketuk: daftar toko yang telat bayar (total = angka di kartu), dan daftar toko yang barangnya masih dititip / belum ditagih (urut jadwal tagih).
- Nota lama tanpa tanggal tagih memakai waktu titip + jarak kunjungan toko.

### Tanda sudah/belum hari ini

Di Beranda (tab Hari ini), daftar Toko, ringkasan, dan Peta: hijau **✓ Sudah ditagih** (nota ditagih atau uang diterima hari ini) / **✓ Sudah dititipi** (hanya titip barang), jingga **Belum** untuk toko jadwal hari ini yang belum dikerjakan. Toko yang sudah dikerjakan tetap tampil di "Hari ini" sampai tengah malam, di bawah yang belum. Dihitung dari nota (`aktivitasHariIni`), jadi membatalkan penagihan juga menghapus tandanya.

## Menu bawah

Hari ini, Peta, Toko, **Profil** (foto, nama, no. HP, alamat, jumlah toko aktif, total omset sejak awal), **Pengaturan** (nama usaha, jarak kunjungan, warna, tampilan, produk, cadangan). Data profil ikut dalam cadangan.

## Omset

Kartu **Omset hari ini** di Beranda → layar **Omset** (`src/screens/Omset.tsx`, hitungan di `src/lib/omset.ts` + tes `omset.test.ts`):

- **Penjualan** = nilai barang laku, dicatat pada hari nota ditagih. **Uang masuk** = pembayaran yang diterima pada harinya (termasuk cicilan dan piutang lama). Catatan versi lama (sebelum berbasis nota) tidak dihitung.
- Tab **Harian** (14 hari), **Mingguan** (12 minggu, mulai Senin), **Bulanan** (12 bulan), **Tahunan**. Grafik batang (ketuk batang untuk memilih periode), perbandingan dengan periode sebelumnya, rincian per toko, dan tabel riwayat.
- Hanya laporan: tidak mengubah angka toko maupun penilaian.

## Penilaian toko (wajib dijaga setiap pembaruan)

Status toko (warna penanda dan label) dihitung di `src/lib/status.ts`:

- **Prospek**: belum pernah ada kunjungan.
- **Telat bayar**: piutang > 0 dan sudah lewat jatuh tempo. Jatuh tempo berlaku sampai akhir hari itu (23.59), jadi telat dihitung mulai besoknya, per **hari kalender** (jatuh tempo Senin → Selasa telat 1, Rabu telat 2, jam berapa pun).
- **Bermasalah** (merah): telat > 14 hari, atau retur ≥ 30% pada kunjungan terakhir.
- **Perhatian** (kuning): telat ≥ 1 hari, atau laku < 30% pada kunjungan terakhir.
- **Lancar** (hijau): selain itu.

Angka toko dihitung ulang dari semua notanya (`ringkasToko` di `src/lib/nota.ts`, dipanggil `hitungUlangToko` di `src/lib/db.ts`):

- **Piutang** = jumlah sisa semua nota yang sudah ditagih.
- **Jatuh tempo** = yang paling awal di antara nota yang masih bersisa. Lunas satu nota → jatuh tempo pindah ke nota berikutnya yang bersisa; semua lunas → tidak ada jatuh tempo.
- **Barang di toko** = isi semua nota *Belum ditagih*.
- **Kunjungan terakhir** = waktu titip atau tagih terbaru.
- **Jadwal** = tanggal paling awal dari tanggal tagih nota titip, jatuh tempo sisa bayar, dan rencana kunjungan manual (`gabungJadwal`). Jadwal tidak mengubah warna toko; terlambat datang menagih hanya ditandai *Terlewat* di Beranda.
- **Laku / retur terakhir** = dari penagihan terbaru (laku ÷ dititip, rusak ÷ dititip).

Setiap fitur baru yang menyentuh titipan, penagihan, piutang, pembayaran, atau jatuh tempo wajib:

1. mengubah nota lalu memanggil `hitungUlangToko` di **satu transaksi** database (jangan menulis angka toko langsung);
2. menambah kasus uji di `src/lib/nota.test.ts` untuk perilaku barunya;
3. lolos `npm test`. GitHub Actions menjalankan tes sebelum membangun web dan APK, jadi build gagal bila penilaian rusak.

## Belum ada

- Terbit di Play Store (APK rilis bertanda tangan sudah ada di GitHub Releases)
