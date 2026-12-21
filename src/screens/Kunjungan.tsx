import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, simpanTitipanAwal } from '../lib/db';
import { hitungItem, hitungKunjungan } from '../lib/hitung';
import { rp } from '../lib/format';
import { useNav } from '../lib/nav';
import { Footer, HeaderBack, Icon, Kartu, Kosong, Langkah, Stepper, TombolUtama } from '../components/ui';
import { PerekamLipat } from '../components/Rekaman';
import { KolomCatatan } from '../components/Catatan';
import { segarkanTokenDrive } from '../lib/drive';

interface Baris { produkId: number; nama: string; harga: number; lalu: number; ditemukan: number; rusak: number; bukaRusak: boolean }

export default function Kunjungan({ tokoId }: { tokoId: number }) {
  const nav = useNav();
  const toko = useLiveQuery(() => db.toko.get(tokoId), [tokoId]);
  const data = useLiveQuery(async () => {
    const stok = (await db.stok.where('tokoId').equals(tokoId).toArray()).filter((x) => x.qty > 0);
    const produk = await db.produk.toArray();
    return { stok, produk };
  }, [tokoId]);
  const [baris, setBaris] = useState<Baris[] | null>(null);
  const [awal, setAwal] = useState<Record<number, number>>({});
  const [catatan, setCatatan] = useState('');

  useEffect(() => {
    if (!data || baris) return;
    if (data.stok.length > 0) {
      setBaris(data.stok.flatMap((x) => {
        const p = data.produk.find((q) => q.id === x.produkId);
        return p ? [{ produkId: p.id!, nama: p.nama, harga: p.harga, lalu: x.qty, ditemukan: x.qty, rusak: 0, bukaRusak: false }] : [];
      }));
    } else setBaris([]);
  }, [data, baris]);

  if (!toko || !data || !baris) return null;
  const titipAwal = data.stok.length === 0;
  const patch = (i: number, p: Partial<Baris>) => setBaris(baris.map((b, k) => (k === i ? { ...b, ...p } : b)));

  /* ---- Titipan pertama: belum ada barang di toko ---- */
  if (titipAwal) {
    const aktif = data.produk.filter((p) => p.aktif);
    const total = aktif.reduce((a, p) => a + (awal[p.id!] ?? 0) * p.harga, 0);
    const qty = aktif.reduce((a, p) => a + (awal[p.id!] ?? 0), 0);
    return (
      <div className="flex h-full flex-col">
        <HeaderBack judul="Titipan pertama" sub={`${toko.nama}${toko.pemilik ? ' · ' + toko.pemilik : ''}`} />
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto *:shrink-0 px-4 pb-4">
          <p className="rounded-xl bg-accent-soft p-3 text-[13px] leading-snug">Belum ada barang di toko ini. Isi jumlah yang dititipkan hari ini. Belum ada tagihan.</p>
          {aktif.length === 0 && <Kosong judul="Daftar produk kosong" isi="Tambahkan produk dan harganya dulu di menu Akun." />}
          {aktif.map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-card p-3.5">
              <div className="min-w-0">
                <p className="truncate text-[15px] font-bold">{p.nama}</p>
                <p className="text-[12.5px] text-sub">{rp(p.harga)} / pcs</p>
              </div>
              <Stepper label={`jumlah titip ${p.nama}`} nilai={awal[p.id!] ?? 0} onUbah={(n) => setAwal({ ...awal, [p.id!]: n })} />
            </div>
          ))}
          <Kartu><KolomCatatan nilai={catatan} onUbah={setCatatan} /></Kartu>
          <PerekamLipat tokoId={tokoId} namaToko={toko.nama} />
        </div>
        <Footer>
          <div className="mb-2.5 flex items-baseline justify-between"><p className="text-[13px] font-semibold text-sub">Nilai titipan · {qty} pcs</p><p className="text-[22px] font-extrabold">{rp(total)}</p></div>
          <TombolUtama disabled={qty === 0} onClick={async () => {
            segarkanTokenDrive();
            const id = await simpanTitipanAwal(tokoId, aktif.map((p) => ({ produkId: p.id!, nama: p.nama, harga: p.harga, qty: awal[p.id!] ?? 0 })), catatan);
            nav.ganti({ n: 'nota', kunjunganId: id });
          }}><Icon n="check" w={2.2} /> <span>Simpan & buat nota</span></TombolUtama>
        </Footer>
      </div>
    );
  }

  /* ---- Kunjungan biasa ---- */
  const h = hitungKunjungan(baris, true);
  return (
    <div className="flex h-full flex-col">
      <HeaderBack judul="Hitung barang" sub={`${toko.nama}${toko.pemilik ? ' · ' + toko.pemilik : ''}`} />
      <Langkah aktif={1} />
      <p className="mx-4 mb-3 rounded-xl bg-accent-soft p-3 text-[13px] leading-snug">Hitung semua barang yang masih ada di toko, termasuk yang rusak. Tagihan dihitung otomatis.</p>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto *:shrink-0 px-4 pb-4">
        {baris.map((b, i) => {
          const r = hitungItem(b);
          const tampilRusak = b.bukaRusak || b.rusak > 0;
          return (
            <div key={b.produkId} className="flex flex-col gap-2.5 rounded-2xl border border-line bg-card p-3.5">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-[15px] font-bold">{b.nama}</p>
                <p className="whitespace-nowrap text-[12.5px] font-semibold text-sub">Titipan lalu {b.lalu}</p>
              </div>
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <p className="text-[12.5px] font-semibold text-sub">Ditemukan di toko</p>
                  {r.over ? (
                    <p className="text-[13px] font-bold text-bad-ink">Lebih dari titipan, cek ulang</p>
                  ) : (
                    <>
                      <p className="text-[14px] font-bold">Laku {r.laku} × {rp(b.harga)}</p>
                      <p className="text-[13px] font-bold text-accent">= {rp(r.subtotal)}</p>
                    </>
                  )}
                </div>
                <Stepper label={`jumlah ditemukan ${b.nama}`} nilai={b.ditemukan} maks={999}
                  onUbah={(n) => patch(i, { ditemukan: n, rusak: Math.min(b.rusak, n) })} />
              </div>
              {tampilRusak ? (
                <div className="flex items-center justify-between gap-3 border-t border-dashed border-line pt-2.5">
                  <div className="flex flex-col gap-0.5">
                    <p className="text-[12.5px] font-bold text-warn-ink">Rusak / kedaluwarsa</p>
                    <p className="text-[12px] text-mute">Ditarik, tidak ditagih</p>
                  </div>
                  <Stepper warna="rusak" label={`jumlah rusak ${b.nama}`} nilai={b.rusak} maks={b.ditemukan} onUbah={(n) => patch(i, { rusak: n })} />
                </div>
              ) : (
                <button type="button" onClick={() => patch(i, { bukaRusak: true })} className="-my-1.5 h-11 self-start border-0 bg-transparent p-0 text-[13px] font-bold text-accent">+ Ada barang rusak?</button>
              )}
            </div>
          );
        })}
        <PerekamLipat tokoId={tokoId} namaToko={toko.nama} />
      </div>
      <Footer>
        <div className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between"><p className="text-[13px] font-semibold text-sub">Tagihan kunjungan ini</p><p className="text-[22px] font-extrabold">{rp(h.tagihan)}</p></div>
          <div className="flex items-baseline justify-between"><p className="text-[12.5px] text-sub">Piutang sebelumnya</p><p className="text-[13px] font-bold">{rp(toko.piutang)}</p></div>
        </div>
        <TombolUtama className="mt-2.5" disabled={h.adaLebih} onClick={() => nav.buka({ n: 'bayar', tokoId, items: baris.map(({ bukaRusak: _b, ...x }) => x) })}>
          <span>Lanjut: bayar & titip ulang</span><Icon n="next" w={2.2} />
        </TombolUtama>
      </Footer>
    </div>
  );
}
