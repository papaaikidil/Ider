import { VoiceRecorder } from 'capacitor-voice-recorder';
import { db } from './db';

export async function bisaMerekam(): Promise<boolean> {
  try {
    return (await VoiceRecorder.canDeviceVoiceRecord()).value;
  } catch {
    return false;
  }
}

export async function mulaiRekam(): Promise<void> {
  const izin = await VoiceRecorder.requestAudioRecordingPermission();
  if (!izin.value) throw new Error('Izin mikrofon ditolak. Aktifkan lewat pengaturan HP.');
  await VoiceRecorder.startRecording();
}

export async function jedaRekam(lanjut: boolean) {
  if (lanjut) await VoiceRecorder.resumeRecording();
  else await VoiceRecorder.pauseRecording();
}

function base64KeBlob(b64: string, mime: string): Blob {
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

/** Hentikan, simpan ke database, kembalikan id rekaman. */
export async function selesaiRekam(tokoId: number): Promise<number> {
  const r = await VoiceRecorder.stopRecording();
  const v = r.value;
  if (!v.recordDataBase64) throw new Error('Rekaman kosong');
  const mime = v.mimeType || 'audio/aac';
  return db.rekaman.add({ tokoId, waktu: Date.now(), durasiMs: v.msDuration, mime, audio: base64KeBlob(v.recordDataBase64, mime), status: 'baru' });
}

export async function batalRekam() {
  try {
    await VoiceRecorder.stopRecording();
  } catch {
    /* tidak sedang merekam */
  }
}
