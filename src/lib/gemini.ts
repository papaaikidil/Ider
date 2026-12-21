import { Directory, Filesystem } from '@capacitor/filesystem';
import type { Rekaman } from './db';
import { hariPendek, jam } from './format';
import { perekamAsli, RekamLatar } from './perekam';
import { keWav } from './wav';

/** Batas Gemini versi gratis untuk berkas suara. */
export const BATAS_GEMINI_MS = 10 * 60 * 1000;

export const perintahGemini = (namaToko: string, waktu: number) =>
  `Ini rekaman percakapan saat saya (sales) berkunjung ke ${namaToko} pada ${hariPendek(waktu)} pukul ${jam(waktu)}. ` +
  'Tolong tuliskan transkripnya dalam bahasa Indonesia, lalu buat kesimpulan singkat: permintaan toko, janji pembayaran, keluhan, dan hal yang perlu saya tindak lanjuti.';

const blobKeBase64 = (b: Blob) => new Promise<string>((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(String(r.result).split(',')[1] ?? '');
  r.onerror = () => rej(r.error);
  r.readAsDataURL(b);
});

/**
 * Kirim rekaman ke aplikasi Gemini sebagai lampiran suara, dengan perintah transkrip + kesimpulan.
 * Perintahnya juga disalin ke papan klip, karena tidak semua aplikasi mengisi teks kiriman.
 * Mengembalikan pesan singkat untuk ditampilkan.
 */
export async function kirimKeGemini(r: Rekaman, namaToko: string): Promise<string> {
  const teks = perintahGemini(namaToko, r.waktu);
  try { await navigator.clipboard.writeText(teks); } catch { /* papan klip diblokir */ }

  if (perekamAsli()) {
    const ext = r.mime.includes('aac') ? 'aac' : r.mime.includes('mpeg') ? 'mp3' : 'm4a';
    const mime = ext === 'aac' ? 'audio/aac' : ext === 'mp3' ? 'audio/mpeg' : 'audio/mp4';
    const w = await Filesystem.writeFile({ path: `gemini/rekaman-${r.id}.${ext}`, data: await blobKeBase64(r.audio), directory: Directory.Cache, recursive: true });
    const h = await RekamLatar.bagikanKeGemini({ jalur: w.uri, teks, mime });
    return h.ke === 'gemini' ? 'Gemini dibuka dengan rekaman terlampir. Kalau kolom perintah kosong, tempel saja: perintahnya sudah disalin.'
      : 'Pilih Gemini di daftar aplikasi. Perintahnya sudah disalin, tempel di Gemini.';
  }

  // Web: M4A dan MP3 langsung; format lain (WebM dari Chrome) diubah ke WAV dulu.
  let isi = r.audio, nama = `rekaman-${r.id}`, mime = r.mime;
  // Chrome sering merekam MP4 berisi Opus; itu bukan M4A biasa, jadi hanya AAC (mp4a) yang dikirim apa adanya.
  if (r.mime.includes('mp4a') || r.mime === 'audio/aac') { nama += r.mime === 'audio/aac' ? '.aac' : '.m4a'; mime = r.mime === 'audio/aac' ? 'audio/aac' : 'audio/mp4'; }
  else if (r.mime.includes('mpeg')) { nama += '.mp3'; mime = 'audio/mpeg'; }
  else { isi = await keWav(r.audio); nama += '.wav'; mime = 'audio/wav'; }
  const file = new File([isi], nama, { type: mime });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text: teks });
      return 'Pilih Gemini di layar berbagi. Perintahnya sudah disalin, tempel di Gemini kalau belum terisi.';
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return '';
    }
  }
  // Tidak bisa berbagi: unduh berkas, lalu buka Gemini untuk dilampirkan manual.
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = nama;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  window.open('https://gemini.google.com/app', '_blank', 'noopener');
  return 'Berkas rekaman diunduh. Di Gemini, ketuk + → Berkas, pilih rekaman itu, lalu tempel perintah yang sudah disalin.';
}
