import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, simpanKunjungan } from '../lib/db';
import { hitungBayar, hitungKunjungan, type ItemHitung, type ModeBayar } from '../lib/hitung';
import { hariPendek, rp, DAY } from '../lib/format';
import { useNav } from '../lib/nav';
import { getSettings } from '../lib/settings';
import { Footer, HeaderBack, Icon, Langkah, TombolUtama } from '../components/ui';

export default function Bayar({ tokoId, items }: { tokoId: number; items: ItemHitung[] }) {
  const nav = useNav();
  const toko = useLiveQuery(() => db.toko.get(tokoId), [tokoId]);
  const [mode, setMode] = useState<ModeBayar>('lunas');
  const [sebagian, setSebagian] = useState(0);
  const [metode, setMetode] = useState<'tunai' | 'transfer'>('tunai');
  const [isiUlang, setIsiUlang] = useState(true);
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState('');
  if (!toko) return null;

  const h = hitungKunjungan(items, isiUlang);
  const total = toko.piutang + h.tagihan;
  const { dibayar, sisa } = hitungBayar(total, mode, sebagian);
  const tempo = Date.now() + (toko.siklusHari ?? getSettings().siklus) * DAY;

  const simpan = async () => {
    setProses(true); setGalat('');
    try {
      const id = await simpanKunjungan({ tokoId, items, isiUlang, mode, sebagian, metode });
      nav.ganti({ n: 'nota', kunjunganId: id });
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal menyimpan');
      setProses(false);
    }
  };

  const modes: [ModeBayar, string][] = [['lunas', 'Lunas'], ['sebagian', 'Sebagian'], ['belum', 'Belum bayar']];
  return (
    <div className="flex h-full flex-col">
      <HeaderBack judul="Bayar & titip ulang" sub={`${toko.nama}${toko.pemilik ? ' · ' + toko.pemilik : ''}`} />
      <Langkah aktif={2} />
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-4">
        <section className="flex flex-col gap-1.5 rounded-2xl border border-line bg-card p-4">
          <p className="text-[13px] font-semibold text-sub">Total yang bisa ditagih</p>
          <p className="text-[28px] font-extrabold tracking-[-0.02em]">{rp(total)}</p>
          <div className="my-1.5 h-px bg-line2" />
          <div className="flex justify-between text-[13px]"><span className="text-sub">Tagihan kunjungan ini</span><span className="font-bold">{rp(h.tagihan)}</span></div>
          <div className="flex justify-between text-[13px]"><span className="text-sub">Piutang sebelumnya</span><span className="font-bold">{rp(toko.piutang)}</span></div>
        </section>

        <section className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-4">
          <h2 className="text-[15px] font-bold">Pembayaran</h2>
          <div className="grid grid-cols-3 gap-2">
            {modes.map(([k, l]) => (
              <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)}
                className={`h-11 rounded-xl text-[13.5px] font-bold ${mode === k ? 'border-2 border-accent bg-accent-soft text-accent' : 'border border-edge bg-card text-ink'}`}>{l}</button>
            ))}
          </div>
          <div className="flex items-end gap-2">
            <label className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="text-[12.5px] font-semibold text-sub">Jumlah dibayar</span>
              <input inputMode="numeric" value={rp(dibayar)} readOnly={mode !== 'sebagian'}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setSebagian(Math.min(total, parseInt(e.target.value.replace(/\D/g, ''), 10) || 0))}
                className={`box-border h-12 w-full rounded-xl border border-edge px-3 text-[16px] font-bold ${mode === 'sebagian' ? 'bg-card' : 'bg-field'}`} />
            </label>
            <div role="group" aria-label="Metode pembayaran" className="box-border flex h-12 flex-none overflow-hidden rounded-xl border border-edge">
              {(['tunai', 'transfer'] as const).map((k) => (
                <button key={k} type="button" aria-pressed={metode === k} onClick={() => setMetode(k)}
                  className={`h-[46px] border-0 px-3 text-[13px] font-bold ${metode === k ? 'bg-accent text-white' : 'bg-card text-ink'}`}>{k === 'tunai' ? 'Tunai' : 'Transfer'}</button>
              ))}
            </div>
          </div>
          {sisa <= 0 ? (
            <div className="flex items-center gap-2.5 rounded-xl bg-[#DCFCE7] px-3 py-2.5 text-[#166534]"><Icon n="check" s={20} w={2.4} /><p className="text-[13.5px] font-bold">Lunas, tidak ada piutang</p></div>
          ) : (
            <div className="flex flex-col gap-0.5 rounded-xl bg-[#FEF9C3] px-3 py-2.5 text-[#713F12]">
              <p className="text-[13.5px] font-bold">Sisa piutang {rp(sisa)}</p>
              <p className="text-[12.5px]">Jatuh tempo kunjungan berikutnya · {hariPendek(tempo)}</p>
            </div>
          )}
        </section>

        <section className="flex flex-col gap-2.5 rounded-2xl border border-line bg-card p-4">
          <h2 className="text-[15px] font-bold">Titip ulang</h2>
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="text-[14px] font-bold">Isi ulang sesuai yang laku</p>
              <p className="text-[12.5px] text-sub">{h.totalLaku} pcs · {rp(h.tagihan)}</p>
            </div>
            <button type="button" role="switch" aria-checked={isiUlang} aria-label="Isi ulang sesuai yang laku" onClick={() => setIsiUlang(!isiUlang)}
              className="flex h-11 w-14 flex-none items-center justify-center border-0 bg-transparent p-0">
              <span className={`box-border flex h-[30px] w-[52px] items-center rounded-full p-[3px] ${isiUlang ? 'justify-end bg-accent' : 'justify-start bg-edge'}`}>
                <span className="size-6 rounded-full bg-white shadow" />
              </span>
            </button>
          </div>
          <div className="flex items-baseline justify-between border-t border-line2 pt-2.5">
            <p className="text-[12.5px] text-sub">Barang di toko setelah ini</p>
            <p className="text-[14px] font-extrabold">{h.stokSesudahQty} pcs · {rp(h.stokSesudahNilai)}</p>
          </div>
        </section>
        {galat && <p className="rounded-xl bg-[#FEE2E2] p-3 text-[13px] font-semibold text-[#991B1B]">{galat}</p>}
      </div>
      <Footer>
        <TombolUtama disabled={proses} onClick={() => void simpan()}><span>Simpan & buat nota</span><Icon n="check" w={2.2} /></TombolUtama>
      </Footer>
    </div>
  );
}
