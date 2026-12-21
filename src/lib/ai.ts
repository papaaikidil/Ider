import { getSettings } from './settings';
import { db } from './db';

/** Kirim rekaman ke Worker (Whisper + Claude) lalu simpan transkrip dan ringkasan. */
export async function prosesRekaman(id: number, namaToko: string): Promise<void> {
  const { aiUrl, aiToken } = getSettings();
  const r = await db.rekaman.get(id);
  if (!r) return;
  if (!aiUrl) {
    await db.rekaman.update(id, { status: 'gagal', galat: 'Alamat server AI belum diisi (Akun → Transkrip & ringkasan).' });
    return;
  }
  await db.rekaman.update(id, { status: 'proses', galat: undefined });
  try {
    const res = await fetch(aiUrl.replace(/\/$/, '') + '/proses', {
      method: 'POST',
      headers: { Authorization: `Bearer ${aiToken}`, 'Content-Type': r.mime || 'audio/aac', 'X-Toko': encodeURIComponent(namaToko) },
      body: r.audio,
    });
    if (!res.ok) throw new Error(`Server menjawab ${res.status}`);
    const j = (await res.json()) as { transkrip: string; ringkasan: string };
    await db.rekaman.update(id, { status: 'selesai', transkrip: j.transkrip, ringkasan: j.ringkasan });
  } catch (e) {
    await db.rekaman.update(id, { status: 'gagal', galat: e instanceof Error ? e.message : 'Gagal memproses' });
  }
}
