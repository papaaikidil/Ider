import { useEffect, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, tagihNota } from '../lib/db';
import { akhirHari, DAY, hariPanjang, rp } from '../lib/format';
import { useNav } from '../lib/nav';
import { getSettings } from '../lib/settings';
import { segarkanTokenDrive } from '../lib/drive';
import { hitungTagih, type ItemNota } from '../lib/nota';
import { PilihTempo } from '../components/Tempo';
import { Footer, HeaderBack, Icon, Stepper, TombolUtama } from '../components/ui';

type Mode = 'lunas' | 'cicil' | 'belum';

const Bagian = ({ no, judul, sub, children }: { no: number; judul: string; sub?: string; children: ReactNode }) => (
  <section className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-4">
    <div className="flex items-start gap-2.5">
      <span className="flex size-7 flex-none items-center justify-center rounded-full bg-accent text-[13px] font-extrabold text-white">{no}</span>
      <div className="flex min-w-0 flex-col gap-0.5"><h2 className="text-[16px] font-extrabold">{judul}</h2>{sub && <p className="text-[12.5px] leading-snug text-sub">{sub}</p>}</div>
    </div>
    {children}
  </section>
);

/** Penagihan di nota yang sama: hitung sisa di rak → terima uang → barang yang ditinggal untuk titipan berikutnya. */
export default function TagihNota({ notaId }: { notaId: number }) {
  const nav = useNav();
  const n = useLiveQuery(() => db.nota.get(notaId), [notaId]);
  const toko = useLiveQuery(async () => (n ? db.toko.get(n.tokoId) : undefined), [n?.tokoId]);
  const produk = useLiveQuery(() => db.produk.toArray(), []);
  const [sisa, setSisa] = useState<Record<number, number>>({});
  const [rusak, setRusak] = useState<Record<number, number>>({});
  const [bukaRusak, setBukaRusak] = useState<Record<number, boolean>>({});
  const [mode, setMode] = useState<Mode>('lunas');
  const [cicil, setCicil] = useState(0);
  const [metode, setMetode] = useState<'tunai' | 'transfer'>('tunai');
  const [tempo, setTempo] = useState<number>();
  const [tagihLagi, setTagihLagi] = useState<number>();
  const [titip, setTitip] = useState<Record<number, number>>({});
  const [ubahTitip, setUbahTitip] = useState(false); // false: titip berikutnya mengikuti sisa barang bagus
  const [lain, setLain] = useState(false);
  const [catatan, setCatatan] = useState('');
  const [mulai, setMulai] = useState(false);
  const [galat, setGalat] = useState('');
  const [sibuk, setSibuk] = useState(false);

  useEffect(() => { if (n && !mulai) { setCatatan(n.catatan ?? ''); setMulai(true); } }, [n, mulai]);
  if (!n || !toko || !produk) return null;
  if (n.status !== 'titip') return <div className="p-6 text-[14px]">Nota ini sudah ditagih.</div>;

  const items: ItemNota[] = n.items.map((i) => ({ ...i, sisa: sisa[i.produkId] ?? i.titip, rusak: rusak[i.produkId] ?? 0 }));
  const h = hitungTagih(items);
  const dibayar = mode === 'lunas' ? h.tagihan : mode === 'belum' ? 0 : Math.min(cicil, h.tagihan);
  const sisaUang = h.tagihan - dibayar;
  const siklus = toko.siklusHari ?? getSettings().siklus;
  const tagihLagiPakai = tagihLagi ?? akhirHari(Date.now() + siklus * DAY);

  // Barang yang ditinggal untuk titipan berikutnya: bawaan = sisa yang masih bagus.
  const sisaBaik = (pid: number) => h.baris.find((b) => b.produkId === pid)?.sisaBaik ?? 0;
  const produkLain = produk.filter((p) => p.aktif && !n.items.some((i) => i.produkId === p.id));
  const baris = [
    ...n.items.map((i) => ({ produkId: i.produkId, nama: i.nama, harga: produk.find((p) => p.id === i.produkId)?.harga ?? i.harga, ada: sisaBaik(i.produkId) })),
    ...(lain ? produkLain.map((p) => ({ produkId: p.id!, nama: p.nama, harga: p.harga, ada: 0 })) : []),
  ];
  const nilaiTitip = (pid: number, ada: number) => (ubahTitip ? titip[pid] ?? ada : ada);
  const titipLagi: ItemNota[] = baris.map((b) => ({ produkId: b.produkId, nama: b.nama, harga: n.items.find((i) => i.produkId === b.produkId)?.harga ?? b.harga, titip: nilaiTitip(b.produkId, b.ada) }));
  const tinggalQty = titipLagi.reduce((a, i) => a + i.titip, 0);
  const pulangQty = baris.reduce((a, b) => a + Math.max(0, b.ada - nilaiTitip(b.produkId, b.ada)), 0);
  const baruQty = baris.reduce((a, b) => a + Math.max(0, nilaiTitip(b.produkId, b.ada) - b.ada), 0);
  // jatuh tempo sisa bayar mengikuti tanggal tagih berikutnya, kecuali dipilih sendiri
  const tempoPakai = tempo ?? (tinggalQty > 0 ? tagihLagiPakai : akhirHari(Date.now() + siklus * DAY));
  const aturSemua = (f: (b: (typeof baris)[number]) => number) => { setUbahTitip(true); setTitip(Object.fromEntries(baris.map((b) => [b.produkId, f(b)]))); };

  const simpan = async () => {
    segarkanTokenDrive();
    setSibuk(true); setGalat('');
    try {
      await tagihNota(notaId, {
        sisa: items.map((i) => ({ produkId: i.produkId, sisa: i.sisa ?? i.titip, rusak: i.rusak ?? 0 })),
        bayar: dibayar, metode, jatuhTempo: sisaUang > 0 ? tempoPakai : undefined, catatan, titipLagi, tagihLagi: tagihLagiPakai,
      });
      nav.ganti({ n: 'nota', notaId, baru: true });
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal menyimpan');
      setSibuk(false);
    }
  };

  const pil = (aktif: boolean) => `h-11 rounded-xl text-[13.5px] font-bold ${aktif ? 'border-2 border-accent bg-accent-soft text-accent' : 'border border-edge bg-card text-ink'}`;
  return (
    <div className="flex h-full flex-col">
      <HeaderBack judul="Tagih nota" sub={`${toko.nama} · ${n.nomor}`} />
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto *:shrink-0 px-4 pb-4">
        <Bagian no={1} judul="Hitung sisa barang di rak" sub="Hitung semua yang masih ada, termasuk yang rusak. Yang tidak ada dianggap laku.">
          {h.baris.map((b) => {
            const tampilRusak = bukaRusak[b.produkId] || b.rusak > 0;
            return (
              <div key={b.produkId} className="flex flex-col gap-2 border-t border-line2 pt-3 first:border-t-0 first:pt-0">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-[15px] font-bold">{b.nama}</p>
                  <p className="whitespace-nowrap text-[12.5px] font-semibold text-sub">Dititip {b.titip}</p>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <p className="text-[12.5px] font-semibold text-sub">Masih ada di rak</p>
                    {b.lebih ? <p className="text-[13px] font-bold text-bad-ink">Lebih dari titipan, cek ulang</p>
                      : b.laku === 0 ? <p className="text-[13px] text-sub">Belum ada yang laku</p>
                      : <p className="text-[13.5px] font-bold">Laku {b.laku} × {rp(b.harga)} = <span className="text-accent">{rp(b.subtotal)}</span></p>}
                  </div>
                  <Stepper label={`sisa di rak ${b.nama}`} nilai={b.sisa} onUbah={(v) => { setSisa({ ...sisa, [b.produkId]: v }); setRusak({ ...rusak, [b.produkId]: Math.min(b.rusak, v) }); }} />
                </div>
                {tampilRusak ? (
                  <div className="flex items-center justify-between gap-3">
                    <div><p className="text-[12.5px] font-bold text-warn-ink">Rusak / kedaluwarsa</p><p className="text-[12px] text-mute">Ditarik, tidak ditagih</p></div>
                    <Stepper warna="rusak" label={`rusak ${b.nama}`} nilai={b.rusak} maks={b.sisa} onUbah={(v) => setRusak({ ...rusak, [b.produkId]: v })} />
                  </div>
                ) : (
                  <button type="button" onClick={() => setBukaRusak({ ...bukaRusak, [b.produkId]: true })} className="-my-1 h-9 self-start border-0 bg-transparent p-0 text-[13px] font-bold text-accent">+ Ada yang rusak?</button>
                )}
              </div>
            );
          })}
          <div className="flex items-baseline justify-between rounded-xl bg-field px-3 py-2.5">
            <span className="text-[13px] font-semibold text-sub">Laku {h.totalLaku} pcs · tagihan</span><span className="text-[20px] font-extrabold">{rp(h.tagihan)}</span>
          </div>
        </Bagian>

        <Bagian no={2} judul="Terima uang" sub={h.tagihan > 0 ? `Tagihan nota ini ${rp(h.tagihan)}` : 'Belum ada yang laku, jadi belum ada tagihan.'}>
          {h.tagihan === 0 && (
            <p className="flex items-start gap-2 rounded-xl bg-field px-3 py-2.5 text-[13px] leading-snug">
              <Icon n="info" s={17} className="mt-px flex-none text-accent" />
              <span>Kurangi angka <b>Masih ada di rak</b> di bagian 1 sesuai sisa barang. Pilihan <b>Lunas / Dicicil / Belum dibayar</b> dan <b>jatuh tempo</b> muncul setelah ada yang laku.</span>
            </p>
          )}
          {h.tagihan > 0 && (
            <>
              <div className="grid grid-cols-3 gap-2">
                {([['lunas', 'Lunas'], ['cicil', 'Dicicil'], ['belum', 'Belum dibayar']] as const).map(([k, l]) => (
                  <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)} className={pil(mode === k)}>{l}</button>
                ))}
              </div>
              <div className="flex items-end gap-2">
                <label className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <span className="text-[12.5px] font-semibold text-sub">Uang diterima</span>
                  <input inputMode="numeric" value={rp(dibayar)} readOnly={mode !== 'cicil'} onFocus={(e) => e.target.select()}
                    onChange={(e) => setCicil(Math.min(h.tagihan, parseInt(e.target.value.replace(/\D/g, ''), 10) || 0))}
                    className={`box-border h-12 w-full rounded-xl border border-edge px-3 text-[16px] font-bold text-ink ${mode === 'cicil' ? 'bg-card' : 'bg-field'}`} />
                </label>
                {dibayar > 0 && (
                  <div role="group" aria-label="Metode pembayaran" className="box-border flex h-12 flex-none overflow-hidden rounded-xl border border-edge">
                    {(['tunai', 'transfer'] as const).map((k) => (
                      <button key={k} type="button" aria-pressed={metode === k} onClick={() => setMetode(k)}
                        className={`h-[46px] border-0 px-3 text-[13px] font-bold ${metode === k ? 'bg-accent text-white' : 'bg-card text-ink'}`}>{k === 'tunai' ? 'Tunai' : 'Transfer'}</button>
                    ))}
                  </div>
                )}
              </div>
              {sisaUang > 0 ? (
                <div className="flex flex-col gap-2">
                  <p className="rounded-xl bg-warn-soft px-3 py-2.5 text-[13.5px] font-bold text-warn-ink">Belum dibayar {rp(sisaUang)} · bayar paling lambat:</p>
                  <PilihTempo nilai={tempoPakai} onUbah={setTempo} siklusHari={siklus} />
                </div>
              ) : (
                <p className="flex items-center gap-2 rounded-xl bg-ok-soft px-3 py-2.5 text-[13.5px] font-bold text-ok-ink"><Icon n="check" s={18} w={2.4} /> Lunas</p>
              )}
            </>
          )}
        </Bagian>

        <Bagian no={3} judul="Barang yang ditinggal di toko" sub="Sisa yang masih bagus otomatis dititip lagi. Ubah kalau mau dibawa pulang atau ditambah barang baru.">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => { setUbahTitip(false); setTitip({}); }} className={`h-10 rounded-full px-3.5 text-[13px] ${pil(!ubahTitip)}`}>Sisa saja</button>
            <button type="button" onClick={() => aturSemua((b) => Math.max(b.ada, n.items.find((i) => i.produkId === b.produkId)?.titip ?? 0))} className="h-10 rounded-full border border-edge bg-card px-3.5 text-[13px] font-bold text-ink">Isi penuh lagi</button>
            <button type="button" onClick={() => aturSemua(() => 0)} className="h-10 rounded-full border border-edge bg-card px-3.5 text-[13px] font-bold text-ink">Bawa pulang semua</button>
          </div>
          {baris.map((b) => {
            const v = nilaiTitip(b.produkId, b.ada);
            const ket = v > b.ada ? `${b.ada ? `sisa ${b.ada} + ` : ''}${v - b.ada} barang baru` : v < b.ada ? `${b.ada - v} dibawa pulang` : b.ada ? 'sisa dititip lagi' : 'tidak dititip';
            return (
              <div key={b.produkId} className="flex items-center justify-between gap-3 border-t border-line2 pt-3">
                <div className="min-w-0">
                  <p className="truncate text-[14.5px] font-bold">{b.nama}</p>
                  <p className={`text-[12.5px] ${v > b.ada ? 'font-bold text-accent' : v < b.ada ? 'font-bold text-warn-ink' : 'text-sub'}`}>{ket}</p>
                </div>
                <Stepper label={`ditinggal ${b.nama}`} nilai={v} onUbah={(x) => { setUbahTitip(true); setTitip({ ...Object.fromEntries(baris.map((y) => [y.produkId, nilaiTitip(y.produkId, y.ada)])), [b.produkId]: x }); }} />
              </div>
            );
          })}
          {!lain && produkLain.length > 0 && (
            <button type="button" onClick={() => setLain(true)} className="h-10 self-start border-0 bg-transparent p-0 text-[13px] font-bold text-accent">+ Tambah produk lain</button>
          )}
          <div className="flex flex-col gap-0.5 rounded-xl bg-field px-3 py-2.5 text-[13px]">
            <p><b>Ditinggal di toko: {tinggalQty} pcs</b>{tinggalQty > 0 ? ' → jadi nota titip baru' : ''}</p>
            {baruQty > 0 && <p className="text-sub">Termasuk {baruQty} barang baru</p>}
            {pulangQty + h.totalRusak > 0 && <p className="text-sub">Dibawa pulang: {pulangQty} bagus{h.totalRusak ? ` + ${h.totalRusak} rusak` : ''}</p>}
          </div>
          {tinggalQty > 0 && (
            <div className="flex flex-col gap-2 border-t border-line2 pt-3">
              <p className="text-[14.5px] font-bold">Kapan datang menagih lagi?</p>
              <PilihTempo nilai={tagihLagiPakai} onUbah={setTagihLagi} siklusHari={siklus} hari={[3, 7, 14, 30]} label="Tanggal tagih" />
              <p className="text-[12.5px] text-sub">Masuk jadwal Beranda pada <b className="text-ink">{hariPanjang(tagihLagiPakai)}</b>.</p>
            </div>
          )}
        </Bagian>

        <Bagian no={4} judul="Catatan di nota" sub="Boleh kosong. Ikut tercetak dan dibaca pemilik toko.">
          <textarea rows={2} value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Mis. sisa dibayar tanggal 28"
            className="box-border w-full resize-y rounded-xl border border-edge bg-card px-3.5 py-3 text-[15px] leading-relaxed text-ink" />
        </Bagian>
        {galat && <p className="rounded-xl bg-bad-soft p-3 text-[13px] font-semibold text-bad-ink">{galat}</p>}
      </div>
      <Footer>
        <div className="mb-2.5 flex items-baseline justify-between">
          <p className="text-[13px] font-semibold text-sub">Tagihan {rp(h.tagihan)} · diterima</p>
          <p className="text-[22px] font-extrabold">{rp(dibayar)}</p>
        </div>
        <TombolUtama disabled={h.adaLebih || sibuk} onClick={() => void simpan()}><Icon n="check" w={2.2} /> <span>Simpan penagihan</span></TombolUtama>
      </Footer>
    </div>
  );
}
