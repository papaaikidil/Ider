import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { hariPendek } from '../lib/format';
import { segarkanTokenDrive } from '../lib/drive';
import { bukaPilihToko } from '../lib/pilihToko';
import { Lapisan } from './ui';

/** Kolom catatan. Untuk bicara langsung, pakai ikon mikrofon di keyboard HP. */
export function KolomCatatan({ nilai, onUbah, label = 'Catatan kunjungan', placeholder = 'Mis. minta tambah stok kacang, bayar sisanya minggu depan', fokus }: {
  nilai: string; onUbah: (v: string) => void; label?: string; placeholder?: string; fokus?: boolean;
}) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor="kolom-catatan" className="text-[15px] font-bold">{label}</label>
      <textarea id="kolom-catatan" rows={4} value={nilai} onChange={(e) => onUbah(e.target.value)} placeholder={placeholder} autoFocus={fokus}
        className="box-border w-full resize-y rounded-xl border border-edge bg-card px-3.5 py-3 text-[15px] leading-relaxed text-ink" />
    </div>
  );
}

/**
 * Lembar menulis catatan. Dengan tokoId: langsung masuk ke toko itu.
 * Tanpa tokoId (dari tombol +): disimpan dulu, lalu sales memilih tokonya.
 */
export function LembarCatatan({ tokoId, tutup }: { tokoId?: number; tutup: () => void }) {
  const [teks, setTeks] = useState('');
  const simpan = async () => {
    segarkanTokenDrive();
    const id = await db.catatan.add({ tokoId: tokoId ?? 0, teks: teks.trim(), waktu: Date.now() });
    tutup();
    if (!tokoId) bukaPilihToko('catatan', id);
  };
  return (
    <Lapisan tutup={tutup}>
      <section role="dialog" aria-label="Tulis catatan" className="pb-safe relative flex flex-col gap-3 rounded-t-3xl bg-card px-5 pb-5 pt-5">
        <KolomCatatan nilai={teks} onUbah={setTeks} label="Tulis catatan" placeholder="Mis. pemilik minta dicoba rasa pedas, bayar sisanya minggu depan" fokus />
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={tutup} className="h-12 rounded-xl border border-edge bg-card text-[14px] font-bold text-ink">Batal</button>
          <button type="button" disabled={!teks.trim()} onClick={() => void simpan()}
            className="h-12 rounded-xl border-0 bg-accent text-[14px] font-bold text-white disabled:opacity-40">{tokoId ? 'Simpan' : 'Simpan & pilih toko'}</button>
        </div>
      </section>
    </Lapisan>
  );
}

/** Catatan terbaru satu toko, untuk kartu toko di peta. */
export function CatatanTerakhir({ tokoId }: { tokoId: number }) {
  const c = useLiveQuery(() => db.catatan.where('tokoId').equals(tokoId).reverse().sortBy('waktu').then((x) => x[0]), [tokoId]);
  if (!c) return null;
  return (
    <div className="rounded-xl bg-field px-3 py-2.5">
      <p className="text-[11.5px] font-semibold text-sub">Catatan · {hariPendek(c.waktu)}</p>
      <p className="line-clamp-3 whitespace-pre-wrap text-[13.5px] leading-snug">{c.teks}</p>
    </div>
  );
}
