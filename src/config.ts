/*
 * Kunci yang ditanam ke aplikasi, supaya sales tidak perlu mengisi apa pun.
 * Keduanya memang terlihat oleh siapa pun yang membuka situs Ider, jadi bukan rahasia:
 * - Kunci MapTiler dilindungi pembatasan alamat (Allowed HTTP origins) di cloud.maptiler.com.
 * - Client ID Google hanya pengenal aplikasi; izin Drive tetap diminta ke pemilik akun.
 * JANGAN menaruh rahasia di sini (kunci berbayar, kata sandi server): file ini ikut ke situs publik.
 * Mengganti kunci: ubah di sini lalu push; GitHub membangun ulang web dan APK.
 */
export const KUNCI_MAPTILER = 'lYp6LPPOH5j1nls88Cbs';
export const GOOGLE_CLIENT_ID = '1075089779770-mvis5m6bnhs2ntnc8gqeipu6mocs667k.apps.googleusercontent.com';
