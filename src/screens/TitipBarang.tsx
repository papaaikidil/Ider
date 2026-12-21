import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { buatNotaTitip, db, ubahTitipan } from '../lib/db';
import { rp } from '../lib/format';
import { useNav } from '../lib/nav';
import { segarkanTokenDrive } from '../lib/drive';
import type { ItemNota } from '../lib/nota';
import { Footer, HeaderBack, Icon, Kartu, Kosong, Stepper, TombolUtama } from '../components/ui';

/** Titip barang: barang yang ditinggal di toko hari ini. Menghasilkan nota "belum ditagih". */
export default function TitipBarang({ tokoId, notaId }: { tokoId: number; notaId?: number }) {
  const nav = useNav();
  const toko = useLiveQuery(() => db.toko.get(tokoId), [tokoId]);
  const produk = useLiveQuery(() => db.produk.toArray(), []);
  const lama = useLiveQuery(async () => (notaId ? db.nota.get(notaId) : null), [notaId]);
  const [qty, setQty] = useState<Record<number, number>>({});
  const [catatan, setCatatan] = useState('');
  const [siap, setSiap] = useState(!notaId);
  const [galat, setGalat] = useState('');
  const [sibuk, setSibuk] = useState(false);

  useEffect(() => {
    if (!lama || siap) return;
    setQty(Object.fromEntries(lama.items.map((i) => [i.produkId, i.titip])));
    setCatatan(lama.catatan ?? '');
    setSiap(true);
  }, [lama, siap]);

  if (!toko || !produk || (notaId && !siap)) return null;
  // produk aktif, ditambah produk nonaktif yang sudah ada di nota yang diubah
  const daftar = produk.filter((p) => p.aktif || (lama?.items.some((i) => i.produkId === p.id) ?? false));
  const items: ItemNota[] = daftar.map((p) => ({
    produkId: p.id!, nama: p.nama, titip: qty[p.id!] ?? 0,
    harga: lama?.items.find((i) => i.produkId === p.id)?.harga ?? p.harga, // harga saat dititip dipertahankan
  }));
  const totalQty = items.reduce((a, i) => a + i.titip, 0);
  const totalNilai = items.reduce((a, i) => a + i.titip * i.harga, 0);

  const simpan = async () => {
    segarkanTokenDrive();
    setSibuk(true); setGalat('');
    try {
      if (notaId) { await ubahTitipan(notaId, items, catatan); nav.kembali(); }
      else nav.ganti({ n: 'nota', notaId: await buatNotaTitip(tokoId, items, catatan), baru: true });
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal menyimpan');
      setSibuk(false);
    }
  };

  return (
    <div className="flex h-full flex-col">
      <HeaderBack judul={notaId ? 'Ubah titipan' : 'Titip barang'} sub={`${toko.nama}${toko.pemilik ? ' · ' + toko.pemilik : ''}`} />
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto *:shrink-0 px-4 pb-4">
        <p className="flex items-start gap-2.5 rounded-xl border border-line bg-card p-3 text-[13px] leading-snug">
          <Icon n="info" s={18} className="mt-px flex-none text-accent" />
          <span>Isi jumlah barang yang <b>ditinggal di toko</b>. Belum ada tagihan. Nanti saat mengambil, buka nota ini lalu ketuk <b>Tagih</b>.</span>
        </p>
        {daftar.length === 0 && <Kosong judul="Daftar produk kosong" isi="Tambahkan produk dan harganya dulu di menu Akun." />}
        {daftar.map((p) => (
          <div key={p.id} className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-card p-3.5">
            <div className="min-w-0">
              <p className="truncate text-[15px] font-bold">{p.nama}</p>
              <p className="text-[12.5px] text-sub">{rp(items.find((i) => i.produkId === p.id)!.harga)} / pcs</p>
            </div>
            <Stepper label={`jumlah titip ${p.nama}`} nilai={qty[p.id!] ?? 0} onUbah={(n) => setQty({ ...qty, [p.id!]: n })} />
          </div>
        ))}
        <Kartu className="flex flex-col gap-2">
          <label htmlFor="catatan-titip" className="text-[15px] font-bold">Catatan di nota <span className="font-semibold text-mute">(boleh kosong)</span></label>
          <textarea id="catatan-titip" rows={2} value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Mis. ditagih 2 minggu lagi"
            className="box-border w-full resize-y rounded-xl border border-edge bg-card px-3.5 py-3 text-[15px] leading-relaxed text-ink" />
        </Kartu>
        {galat && <p className="rounded-xl bg-bad-soft p-3 text-[13px] font-semibold text-bad-ink">{galat}</p>}
      </div>
      <Footer>
        <div className="mb-2.5 flex items-baseline justify-between"><p className="text-[13px] font-semibold text-sub">Dititip · {totalQty} pcs</p><p className="text-[22px] font-extrabold">{rp(totalNilai)}</p></div>
        <TombolUtama disabled={totalQty === 0 || sibuk} onClick={() => void simpan()}>
          <Icon n="check" w={2.2} /> <span>{notaId ? 'Simpan perubahan' : 'Simpan & buat nota titip'}</span>
        </TombolUtama>
      </Footer>
    </div>
  );
}
