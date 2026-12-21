import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, simpanKunjungan } from '../lib/db';
import { hitungBayar, hitungItem, hitungKunjungan, type ItemHitung, type ModeBayar } from '../lib/hitung';
import { akhirHari, rp, DAY } from '../lib/format';
import { useNav } from '../lib/nav';
import { getSettings } from '../lib/settings';
import { Footer, HeaderBack, Icon, Kartu, Langkah, Stepper, TombolUtama } from '../components/ui';
import { KolomCatatan } from '../components/Catatan';
import { segarkanTokenDrive } from '../lib/drive';
import { PilihTempo } from '../components/Tempo';

export default function Bayar({ tokoId, items }: { tokoId: number; items: ItemHitung[] }) {
  const nav = useNav();
  const toko = useLiveQuery(() => db.toko.get(tokoId), [tokoId]);
  const [mode, setMode] = useState<ModeBayar>('lunas');
  const [sebagian, setSebagian] = useState(0);
  const [metode, setMetode] = useState<'tunai' | 'transfer'>('tunai');
  const [isiUlang, setIsiUlang] = useState(true); // true = isi ulang sesuai yang laku; false = atur sendiri
  const [titip, setTitip] = useState<Record<number, number>>({});
  const [catatan, setCatatan] = useState('');
  const [catatanNota, setCatatanNota] = useState('');
  const [tempoPilih, setTempoPilih] = useState<number>();
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState('');
  const produk = useLiveQuery(() => db.produk.toArray(), []);
  if (!toko || !produk) return null;

  // Mode atur sendiri: semua produk di toko + produk aktif lain yang bisa mulai dititip.
  const lain: ItemHitung[] = produk
    .filter((p) => p.aktif && !items.some((i) => i.produkId === p.id))
    .map((p) => ({ produkId: p.id!, nama: p.nama, harga: p.harga, lalu: 0, ditemukan: 0, rusak: 0 }));
  const semua: ItemHitung[] = isiUlang ? items : [...items, ...lain].map((i) => ({ ...i, titip: titip[i.produkId] ?? (i.lalu > 0 ? hitungItem(i).laku : 0) }));
  const h = hitungKunjungan(semua, isiUlang);
  const total = toko.piutang + h.tagihan;
  const { dibayar, sisa } = hitungBayar(total, mode, sebagian);
  const siklus = toko.siklusHari ?? getSettings().siklus;
  const tempo = tempoPilih ?? akhirHari(Date.now() + siklus * DAY);

  const simpan = async () => {
    segarkanTokenDrive(); // harus sebelum await: jendela Google hanya boleh dibuka dari ketukan
    setProses(true); setGalat('');
    try {
      const id = await simpanKunjungan({ tokoId, items: semua, isiUlang, mode, sebagian, metode, catatan, catatanNota, jatuhTempo: sisa > 0 ? tempo : undefined });
      nav.ganti({ n: 'nota', kunjunganId: id, baru: true });
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal menyimpan');
      setProses(false);
    }
  };

  const modes: [ModeBayar, string][] = [['lunas', 'Lunas'], ['sebagian', 'Dicicil'], ['belum', 'Belum dibayar']];
  return (
    <div className="flex h-full flex-col">
      <HeaderBack judul="Bayar & titip ulang" sub={`${toko.nama}${toko.pemilik ? ' · ' + toko.pemilik : ''}`} />
      <Langkah aktif={2} />
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto *:shrink-0 px-4 pb-4">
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
            <div className="flex items-center gap-2.5 rounded-xl bg-ok-soft px-3 py-2.5 text-ok-ink"><Icon n="check" s={20} w={2.4} /><p className="text-[13.5px] font-bold">Lunas, tidak ada piutang</p></div>
          ) : (
            <div className="flex flex-col gap-2.5">
              <p className="rounded-xl bg-warn-soft px-3 py-2.5 text-[13.5px] font-bold text-warn-ink">Sisa piutang {rp(sisa)} · dibayar paling lambat:</p>
              <PilihTempo nilai={tempo} onUbah={setTempoPilih} siklusHari={siklus} />
            </div>
          )}
        </section>

        <section className="flex flex-col gap-2.5 rounded-2xl border border-line bg-card p-4">
          <h2 className="text-[15px] font-bold">Titip ulang</h2>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Cara titip ulang">
            {([[true, 'Sesuai yang laku'], [false, 'Atur sendiri']] as const).map(([k, l]) => (
              <button key={l} type="button" role="radio" aria-checked={isiUlang === k} onClick={() => setIsiUlang(k)}
                className={`h-11 rounded-xl text-[13.5px] font-bold ${isiUlang === k ? 'border-2 border-accent bg-accent-soft text-accent' : 'border border-edge bg-card text-ink'}`}>{l}</button>
            ))}
          </div>
          {isiUlang ? (
            <p className="text-[13px] text-sub">Isi lagi sebanyak yang laku: <b className="text-ink">{h.titipBaruQty} pcs · {rp(h.titipBaruNilai)}</b></p>
          ) : (
            <div className="flex flex-col">
              <div className="flex items-center justify-between pb-1">
                <p className="text-[12.5px] text-sub">Jumlah titip baru per produk</p>
                <button type="button" onClick={() => setTitip(Object.fromEntries(semua.map((i) => [i.produkId, 0])))} className="h-9 border-0 bg-transparent p-0 text-[12.5px] font-bold text-accent">Nolkan semua</button>
              </div>
              {semua.map((i, k) => (
                <div key={i.produkId} className={`flex items-center justify-between gap-3 py-2 ${k ? 'border-t border-line2' : ''}`}>
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-bold">{i.nama}</p>
                    <p className="text-[12px] text-sub">{i.lalu > 0 ? `Sisa di toko ${hitungItem(i).sisaBaik} · laku ${hitungItem(i).laku}` : 'Belum ada di toko ini'}</p>
                  </div>
                  <Stepper label={`titip baru ${i.nama}`} nilai={i.titip ?? 0} onUbah={(n) => setTitip({ ...titip, [i.produkId]: n })} />
                </div>
              ))}
            </div>
          )}
          <div className="flex items-baseline justify-between border-t border-line2 pt-2.5">
            <p className="text-[12.5px] text-sub">Barang di toko setelah ini</p>
            <p className="text-[14px] font-extrabold">{h.stokSesudahQty} pcs · {rp(h.stokSesudahNilai)}</p>
          </div>
        </section>

        <Kartu className="flex flex-col gap-2">
          <label htmlFor="catatan-nota" className="text-[15px] font-bold">Catatan di nota</label>
          <p className="-mt-1 text-[12.5px] text-sub">Ikut tercetak di nota dan dibaca pemilik toko.</p>
          <textarea id="catatan-nota" rows={2} value={catatanNota} onChange={(e) => setCatatanNota(e.target.value)} placeholder="Mis. sisa dibayar tanggal 28, barang pengganti menyusul"
            className="box-border w-full resize-y rounded-xl border border-edge bg-card px-3.5 py-3 text-[15px] leading-relaxed text-ink" />
        </Kartu>
        <Kartu><KolomCatatan nilai={catatan} onUbah={setCatatan} label="Catatan pribadi (tidak masuk nota)" /></Kartu>
        {galat && <p className="rounded-xl bg-bad-soft p-3 text-[13px] font-semibold text-bad-ink">{galat}</p>}
      </div>
      <Footer>
        <TombolUtama disabled={proses} onClick={() => void simpan()}><span>Simpan & buat nota</span><Icon n="check" w={2.2} /></TombolUtama>
      </Footer>
    </div>
  );
}
