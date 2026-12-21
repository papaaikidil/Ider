import { Capacitor, registerPlugin } from '@capacitor/core';
import { Filesystem } from '@capacitor/filesystem';

/*
 * Perekam suara.
 * - APK: plugin buatan sendiri "RekamLatar" (android/.../RekamService.java). Merekam lewat layanan latar depan
 *   Android, jadi tetap jalan saat layar mati. Hasilnya .m4a (AAC).
 * - Web: MediaRecorder di browser. Chrome di Android bisa memutus mikrofon saat layar mati; tidak bisa dijamin.
 */

interface RekamLatarPlugin {
  mulai(): Promise<void>;
  jeda(): Promise<void>;
  lanjut(): Promise<void>;
  berhenti(): Promise<{ jalur: string; durasiMs: number; mime: string }>;
  status(): Promise<{ merekam: boolean; dijeda: boolean; durasiMs: number }>;
  bagikanKeGemini(o: { jalur: string; teks: string; mime: string }): Promise<{ ke: 'gemini' | 'pilihan' }>;
}
export const RekamLatar = registerPlugin<RekamLatarPlugin>('RekamLatar');
export const perekamAsli = () => Capacitor.isNativePlatform();

let rec: MediaRecorder | null = null;
let aliran: MediaStream | null = null;
let potongan: Blob[] = [];

const JENIS_WEB = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];

export async function mulaiRekam(): Promise<void> {
  if (perekamAsli()) return RekamLatar.mulai();
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw new Error('Browser ini tidak bisa merekam suara.');
  try {
    aliran = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  } catch (e) {
    const n = e instanceof Error ? e.name : '';
    throw new Error(/NotAllowed|Security/.test(n) ? 'Izin mikrofon ditolak. Izinkan mikrofon untuk situs ini di pengaturan browser.' : 'Mikrofon tidak bisa dipakai.');
  }
  const mimeType = JENIS_WEB.find((m) => MediaRecorder.isTypeSupported(m));
  rec = new MediaRecorder(aliran, mimeType ? { mimeType, audioBitsPerSecond: 64000 } : undefined);
  potongan = [];
  rec.ondataavailable = (e) => { if (e.data.size) potongan.push(e.data); };
  rec.start(1000); // potongan per detik: bila terputus, yang sudah terekam tidak hilang
}

export async function jedaRekam(lanjut: boolean): Promise<void> {
  if (perekamAsli()) return lanjut ? RekamLatar.lanjut() : RekamLatar.jeda();
  if (!rec) return;
  if (lanjut && rec.state === 'paused') rec.resume();
  if (!lanjut && rec.state === 'recording') rec.pause();
}

function tutupWeb() {
  aliran?.getTracks().forEach((t) => t.stop());
  aliran = null;
  rec = null;
}

/** Hentikan rekaman dan kembalikan suaranya. durasiMs diisi bila perekam tahu durasi pastinya. */
export async function selesaiRekam(): Promise<{ audio: Blob; mime: string; durasiMs?: number }> {
  if (perekamAsli()) {
    const r = await RekamLatar.berhenti();
    const isi = await (await fetch(Capacitor.convertFileSrc(r.jalur))).blob();
    await Filesystem.deleteFile({ path: r.jalur }).catch(() => undefined); // salinan sudah masuk database
    return { audio: new Blob([isi], { type: r.mime }), mime: r.mime, durasiMs: r.durasiMs };
  }
  const r = rec;
  if (!r) throw new Error('Tidak sedang merekam');
  await new Promise<void>((res) => { r.onstop = () => res(); r.stop(); });
  const mime = r.mimeType || 'audio/webm';
  tutupWeb();
  const audio = new Blob(potongan, { type: mime });
  potongan = [];
  if (!audio.size) throw new Error('Rekaman kosong');
  return { audio, mime };
}

export async function batalRekam(): Promise<void> {
  if (perekamAsli()) {
    try {
      const r = await RekamLatar.berhenti();
      await Filesystem.deleteFile({ path: r.jalur }).catch(() => undefined);
    } catch { /* tidak sedang merekam */ }
    return;
  }
  if (rec && rec.state !== 'inactive') rec.stop();
  potongan = [];
  tutupWeb();
}

/** APK: rekaman bisa masih jalan setelah tampilan aplikasi dimuat ulang (layanan latar tetap hidup). */
export async function statusAsli(): Promise<{ merekam: boolean; dijeda: boolean; durasiMs: number } | null> {
  if (!perekamAsli()) return null;
  try { return await RekamLatar.status(); } catch { return null; }
}
