import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, tambahCatatan } from '../lib/db';
import { hariPendek, jam } from '../lib/format';
import { segarkanTokenDrive } from '../lib/drive';
import { Icon, Kartu } from './ui';

/** Kolom catatan. Untuk bicara langsung, pakai ikon mikrofon di keyboard HP. */
export function KolomCatatan({ nilai, onUbah, label = 'Catatan kunjungan', placeholder = 'Mis. minta tambah stok kacang, bayar sisanya minggu depan' }: {
  nilai: string; onUbah: (v: string) => void; label?: string; placeholder?: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor="kolom-catatan" className="text-[15px] font-bold">{label}</label>
      <textarea id="kolom-catatan" rows={3} value={nilai} onChange={(e) => onUbah(e.target.value)} placeholder={placeholder}
        className="box-border w-full resize-y rounded-xl border border-edge bg-card px-3.5 py-3 text-[15px] leading-relaxed text-ink" />
    </div>
  );
}

/** Catatan tanpa transaksi, mis. toko prospek yang belum mau dititipi. */
export function CatatanBaru({ tokoId }: { tokoId: number }) {
  const [teks, setTeks] = useState('');
  const [tersimpan, setTersimpan] = useState(false);
  return (
    <Kartu className="flex flex-col gap-3">
      <KolomCatatan nilai={teks} onUbah={(v) => { setTeks(v); setTersimpan(false); }} label="Tulis catatan" placeholder="Mis. pemilik minta dicoba bulan depan" />
      <button type="button" disabled={!teks.trim()} onClick={() => {
        segarkanTokenDrive();
        void tambahCatatan(tokoId, teks).then(() => { setTeks(''); setTersimpan(true); });
      }} className="h-12 rounded-xl border-0 bg-accent text-[14px] font-bold text-white disabled:opacity-40">Simpan catatan</button>
      {tersimpan && <p className="text-[12.5px] font-semibold text-ok-ink">Catatan tersimpan.</p>}
    </Kartu>
  );
}

export function DaftarCatatan({ tokoId }: { tokoId: number }) {
  const list = useLiveQuery(() => db.catatan.where('tokoId').equals(tokoId).reverse().sortBy('waktu'), [tokoId]);
  if (!list?.length) return null;
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-[15px] font-bold">Catatan</h2>
      <div className="overflow-hidden rounded-2xl border border-line bg-card">
        {list.map((c, i) => (
          <div key={c.id} className={`flex flex-col gap-1 px-3.5 py-3 ${i ? 'border-t border-line2' : ''}`}>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[12.5px] font-semibold text-sub">{hariPendek(c.waktu)} · {jam(c.waktu)}{c.kunjunganId ? ' · saat kunjungan' : ''}</p>
              <button type="button" aria-label="Hapus catatan" onClick={() => { if (confirm('Hapus catatan ini?')) void db.catatan.delete(c.id!); }}
                className="-mr-2 flex size-9 items-center justify-center border-0 bg-transparent p-0 text-mute"><Icon n="x" s={16} /></button>
            </div>
            <p className="whitespace-pre-wrap text-[14px] leading-relaxed">{c.teks}</p>
          </div>
        ))}
      </div>
    </section>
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
