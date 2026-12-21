import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, tambahCatatan } from '../lib/db';
import { gabungTeks, useDikte } from '../lib/dikte';
import { hariPendek, jam } from '../lib/format';
import { segarkanTokenDrive } from '../lib/drive';
import { Icon, Kartu } from './ui';

/** Kolom catatan dengan tombol dikte. Teks hasil dikte bisa langsung dirapikan dengan mengetik. */
export function KolomCatatan({ nilai, onUbah, label = 'Catatan kunjungan', placeholder = 'Mis. minta tambah stok kacang, bayar sisanya minggu depan' }: {
  nilai: string; onUbah: (v: string) => void; label?: string; placeholder?: string;
}) {
  // ref menyimpan teks terbaru supaya dua hasil dikte beruntun tidak saling menimpa
  const terkini = useRef(nilai);
  terkini.current = nilai;
  const d = useDikte((t) => { const n = gabungTeks(terkini.current, t); terkini.current = n; onUbah(n); });
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="kolom-catatan" className="text-[15px] font-bold">{label}</label>
        {d.didukung !== false && (
          <button type="button" onClick={d.aktif ? d.berhenti : d.mulai} aria-pressed={d.aktif}
            className={`inline-flex h-10 items-center gap-1.5 rounded-full border-0 px-3.5 text-[13px] font-bold ${d.aktif ? 'bg-[#DC2626] text-white' : 'bg-accent-soft text-accent'}`}>
            <Icon n={d.aktif ? 'stop' : 'mic'} s={18} /> {d.aktif ? 'Berhenti' : 'Dikte'}
          </button>
        )}
      </div>
      <textarea id="kolom-catatan" rows={3} value={nilai} onChange={(e) => onUbah(e.target.value)} placeholder={placeholder}
        className="box-border w-full resize-y rounded-xl border border-edge bg-card px-3.5 py-3 text-[15px] leading-relaxed text-ink" />
      {d.aktif && (
        <p role="status" className="flex items-start gap-2 rounded-xl bg-bad-soft px-3 py-2 text-[13px] text-bad-ink">
          <span className="mt-1.5 size-2 flex-none animate-pulse rounded-full bg-[#DC2626]" />
          <span>{d.sementara ? <i>{d.sementara}</i> : 'Mendengarkan… bicara saja, ketuk Berhenti kalau sudah.'}</span>
        </p>
      )}
      {d.galat && <p className="rounded-xl bg-warn-soft px-3 py-2 text-[12.5px] text-warn-ink">{d.galat}</p>}
      {d.didukung === false && <p className="text-[12px] text-mute">Untuk mendikte, ketuk ikon mikrofon di keyboard HP.</p>}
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
