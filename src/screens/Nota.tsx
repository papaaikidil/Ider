import { useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { angka, rp, waktuLengkap } from '../lib/format';
import { useSettings } from '../lib/settings';
import { useNav } from '../lib/nav';
import { bagikanBerkas } from '../lib/perangkat';
import { Icon } from '../components/ui';

export default function Nota({ kunjunganId }: { kunjunganId: number }) {
  const nav = useNav();
  const s = useSettings();
  const k = useLiveQuery(() => db.kunjungan.get(kunjunganId), [kunjunganId]);
  const toko = useLiveQuery(async () => (k ? db.toko.get(k.tokoId) : undefined), [k]);
  const ref = useRef<HTMLElement>(null);
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState('');
  if (!k || !toko) return null;

  const kirim = async (judul: string) => {
    if (!ref.current) return;
    setSibuk(true); setGalat('');
    try {
      const url = await toPng(ref.current, { pixelRatio: 2, backgroundColor: '#FFFFFF' });
      const blob = await (await fetch(url)).blob();
      await bagikanBerkas(blob, `${k.nomor}.png`, judul);
    } catch (e) {
      if (!(e instanceof Error && /abort|cancel/i.test(e.name + e.message))) setGalat('Nota belum bisa dikirim. Coba lagi.');
    } finally {
      setSibuk(false);
    }
  };

  const retur = k.items.filter((i) => i.rusak > 0);
  const nama = toko.pemilik ? `${toko.nama} (${toko.pemilik})` : toko.nama;
  const lunas = k.sisa <= 0;
  const titipBaruQty = k.items.reduce((a, i) => a + i.titipBaru, 0);

  return (
    <div className="pt-safe pb-safe flex h-full flex-col gap-3.5 overflow-y-auto *:shrink-0 bg-surface px-6 pb-5 pt-4">
      <header className="flex items-center gap-3">
        <div className="flex size-12 flex-none items-center justify-center rounded-full bg-ok-soft text-ok-ink"><Icon n="check" s={24} w={2.6} /></div>
        <div className="flex flex-col gap-0.5">
          <h1 className="text-[19px] font-extrabold">{k.titipanAwal ? 'Titipan tersimpan' : 'Kunjungan tersimpan'}</h1>
          <p className="text-[13px] text-sub">Nota siap dikirim{toko.pemilik ? ` ke ${toko.pemilik}` : ''}</p>
        </div>
      </header>

      <article ref={ref} aria-label="Pratinjau nota" className="terang flex flex-col gap-3 rounded-2xl bg-white p-[18px] shadow-[0_6px_20px_rgba(15,23,42,0.10)]">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-col gap-0.5">
            <p className="text-[15px] font-extrabold">{s.usaha || 'Nama usaha'}</p>
            <p className="text-[12px] text-sub">{[s.hp, 'Nota titip'].filter(Boolean).join(' · ')}</p>
          </div>
          <p className="whitespace-nowrap text-[11.5px] font-semibold text-sub">{k.nomor}</p>
        </div>
        <div className="border-t border-dashed border-edge" />
        <div className="flex flex-col gap-[3px] text-[12.5px]">
          <p><span className="text-sub">Toko </span><span className="font-bold">{nama}</span></p>
          <p><span className="text-sub">Waktu </span><span className="font-bold">{waktuLengkap(k.waktu)}</span></p>
        </div>

        {k.titipanAwal ? (
          <table className="w-full border-separate border-spacing-0 text-[12px]">
            <thead><tr>
              {['Produk', 'Titip', 'Jumlah'].map((h, i) => <th key={h} scope="col" className={`border-b border-edge py-1.5 font-bold text-sub ${i ? 'text-right' : 'text-left'}`}>{h}</th>)}
            </tr></thead>
            <tbody>
              {k.items.map((i) => (
                <tr key={i.produkId}><th scope="row" className="py-1.5 text-left font-semibold">{i.nama}</th><td className="text-right">{i.titipBaru}</td><td className="text-right">{angka(i.titipBaru * i.harga)}</td></tr>
              ))}
            </tbody>
            <tfoot><tr><th scope="row" className="pt-2 text-left text-[13px] font-extrabold">Nilai titipan</th><td /><td className="pt-2 text-right text-[13px] font-extrabold">{angka(k.stokSesudahNilai)}</td></tr></tfoot>
          </table>
        ) : (
          <table className="w-full border-separate border-spacing-0 text-[12px]">
            <thead><tr>
              {[['Produk', '40%'], ['Lalu', '13%'], ['Sisa', '13%'], ['Laku', '13%'], ['Jumlah', '21%']].map(([h, w], i) => (
                <th key={h} scope="col" style={{ width: w }} className={`border-b border-edge py-1.5 font-bold text-sub ${i ? 'text-right' : 'text-left'}`}>{h}</th>
              ))}
            </tr></thead>
            <tbody>
              {k.items.filter((i) => i.lalu > 0).map((i) => (
                <tr key={i.produkId}>
                  <th scope="row" className="py-1.5 text-left font-semibold">{i.nama.replace(/\s\d+\s?(g|ml)$/i, '')}</th>
                  <td className="text-right">{i.lalu}</td><td className="text-right">{i.ditemukan}</td>
                  <td className="text-right font-bold">{i.laku}</td><td className="text-right">{angka(i.subtotal)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><th scope="row" className="border-t border-edge pt-2 text-left text-[13px] font-extrabold">Tagihan</th><td className="border-t border-edge" /><td className="border-t border-edge" /><td className="border-t border-edge" /><td className="border-t border-edge pt-2 text-right text-[13px] font-extrabold">{angka(k.tagihan)}</td></tr></tfoot>
          </table>
        )}

        {retur.length > 0 && (
          <p className="rounded-lg bg-warn-soft px-2.5 py-1.5 text-[12px] font-semibold text-warn-ink">Retur ditarik: {retur.map((i) => `${i.nama.replace(/\s\d+\s?(g|ml)$/i, '')} ${i.rusak} (rusak)`).join(', ')}</p>
        )}

        {!k.titipanAwal && (
          <div className="flex flex-col gap-1 text-[12.5px]">
            <div className="flex justify-between"><span className="text-sub">Piutang sebelumnya</span><span className="font-bold">{rp(k.piutangSebelum)}</span></div>
            <div className="flex justify-between"><span className="text-sub">Dibayar ({k.metode})</span><span className="font-bold">{rp(k.dibayar)}</span></div>
            <div className="flex justify-between text-[13.5px]"><span className="font-bold">Sisa piutang</span><span className={`font-extrabold ${lunas ? 'text-ok-ink' : 'text-warn-ink'}`}>{rp(k.sisa)}{lunas ? ' · Lunas' : ''}</span></div>
          </div>
        )}
        <div className="border-t border-dashed border-edge" />
        {!k.titipanAwal && !k.isiUlang && titipBaruQty > 0 && (
          <p className="text-[12px] leading-snug"><span className="text-sub">Titip baru: </span>{k.items.filter((i) => i.titipBaru > 0).map((i) => `${i.nama.replace(/\s\d+\s?(g|ml)$/i, '')} ${i.titipBaru}`).join(', ')}</p>
        )}
        <div className="flex justify-between gap-2 text-[12.5px]">
          <span className="text-sub">{titipBaruQty > 0 ? `Titip baru ${titipBaruQty} pcs` : 'Tanpa titip baru'}</span>
          <span className="font-bold">Barang di toko {rp(k.stokSesudahNilai)}</span>
        </div>
        <p className="text-center text-[11px] text-mute">Terima kasih · dicatat dengan Ider</p>
      </article>

      <div className="flex items-start gap-2.5 rounded-xl bg-card/60 px-3.5 py-3 text-sub">
        <Icon n="info" className="mt-px flex-none" />
        <p className="text-[12.5px] leading-snug">Nota dikirim sebagai gambar. Pilih WhatsApp lalu pilih chat pemilik toko di layar berbagi. Bisa dikirim ulang dari riwayat toko.</p>
      </div>
      {galat && <p className="rounded-xl bg-bad-soft p-3 text-[13px] font-semibold text-bad-ink">{galat}</p>}

      <div className="mt-auto flex flex-col gap-2.5">
        <button type="button" disabled={sibuk} onClick={() => void kirim('Kirim nota')} className="flex h-[52px] items-center justify-center gap-2 rounded-[14px] border-0 bg-accent text-[15px] font-bold text-white disabled:opacity-50">
          <Icon n="chat" s={20} /><span>{sibuk ? 'Menyiapkan nota…' : `Kirim nota${toko.pemilik ? ` ke ${toko.pemilik}` : ''}`}</span>
        </button>
        <div className="grid grid-cols-2 gap-2.5">
          <button type="button" disabled={sibuk} onClick={() => void kirim('Simpan nota')} className="h-12 rounded-[14px] border border-edge bg-card text-[14px] font-bold text-ink disabled:opacity-50">Simpan gambar</button>
          <button type="button" onClick={() => nav.tab('home')} className="h-12 rounded-[14px] border border-edge bg-card text-[14px] font-bold text-ink">Selesai</button>
        </div>
      </div>
    </div>
  );
}
