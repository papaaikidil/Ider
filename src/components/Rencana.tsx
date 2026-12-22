import { useState } from 'react';
import { aturRencana, siklusToko, type Toko } from '../lib/db';
import { akhirHari, DAY, hariPanjang } from '../lib/format';
import { hariTerlewat } from '../lib/nota';
import { segarkanTokenDrive } from '../lib/drive';
import { PilihTempo } from './Tempo';
import { Icon, Lapisan } from './ui';

const SARAN = ['Tawarkan titip barang', 'Ambil uang', 'Antar barang tambahan', 'Cek stok'];

/** Jadwalkan kunjungan sendiri: tanggal + keperluan. Masuk jadwal Hari ini / Besok / Lusa di Beranda. */
export function LembarRencana({ toko, tutup }: { toko: Toko; tutup: () => void }) {
  const [tgl, setTgl] = useState(toko.rencana?.tanggal ?? akhirHari(Date.now() + DAY));
  const [catatan, setCatatan] = useState(toko.rencana?.catatan ?? '');
  const [sibuk, setSibuk] = useState(false);
  const simpan = async (hapus = false) => {
    segarkanTokenDrive();
    setSibuk(true);
    try { await aturRencana(toko.id!, hapus ? undefined : { tanggal: tgl, catatan }); tutup(); } finally { setSibuk(false); }
  };
  return (
    <Lapisan tutup={tutup}>
      <section role="dialog" aria-label="Jadwalkan kunjungan" className="pb-safe relative flex max-h-[90%] flex-col gap-3 overflow-y-auto rounded-t-3xl bg-card px-5 pb-5 pt-5">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-[19px] font-extrabold">Jadwalkan kunjungan</h2>
          <p className="text-[13px] text-sub">{toko.nama} masuk jadwal Beranda pada tanggal ini.</p>
        </div>
        <PilihTempo nilai={tgl} onUbah={setTgl} siklusHari={siklusToko(toko)} hari={[0, 1, 2, 3, 7]} label="Tanggal kunjungan" tanpaSiklus />
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-bold">Keperluan <span className="font-normal text-sub">(boleh kosong)</span></span>
          <input value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Mis. tawarkan produk baru" maxLength={80}
            className="box-border h-12 w-full rounded-xl border border-edge bg-card px-3.5 text-[15px] text-ink" />
        </label>
        <div className="flex flex-wrap gap-2">
          {SARAN.map((x) => (
            <button key={x} type="button" onClick={() => setCatatan(x)} className={`h-9 rounded-full px-3 text-[12.5px] font-bold ${catatan === x ? 'border-2 border-accent bg-accent-soft text-accent' : 'border border-edge bg-card text-ink'}`}>{x}</button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button type="button" onClick={tutup} className="h-12 rounded-xl border border-edge bg-card text-[14px] font-bold text-ink">Batal</button>
          <button type="button" disabled={sibuk} onClick={() => void simpan()} className="h-12 rounded-xl border-0 bg-accent text-[14px] font-bold text-white disabled:opacity-50">Simpan jadwal</button>
        </div>
        {toko.rencana && (
          <button type="button" disabled={sibuk} onClick={() => void simpan(true)} className="h-10 border-0 bg-transparent text-[13px] font-bold text-bad-ink">Hapus jadwal ini</button>
        )}
      </section>
    </Lapisan>
  );
}

/** Di halaman toko: rencana kunjungan yang sedang berlaku, atau tombol untuk membuatnya. */
export function KartuRencana({ toko }: { toko: Toko }) {
  const [buka, setBuka] = useState(false);
  const r = toko.rencana;
  const lewat = r ? hariTerlewat(r.tanggal) : 0;
  return (
    <>
      {r ? (
        <div className={`flex items-center gap-3 rounded-2xl border p-3.5 ${lewat ? 'border-bad-ink/30 bg-bad-soft' : 'border-line bg-card'}`}>
          <div className={`flex size-10 flex-none items-center justify-center rounded-xl ${lewat ? 'bg-card text-bad-ink' : 'bg-accent-soft text-accent'}`}><Icon n="calendar" /></div>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <p className={`text-[12.5px] font-semibold ${lewat ? 'text-bad-ink' : 'text-sub'}`}>{lewat ? `Rencana kunjungan terlewat ${lewat} hari` : 'Rencana kunjungan'}</p>
            <p className="text-[15px] font-bold">{hariPanjang(r.tanggal)}</p>
            {r.catatan && <p className="truncate text-[13px] text-sub">{r.catatan}</p>}
          </div>
          <button type="button" onClick={() => setBuka(true)} className="h-10 flex-none rounded-xl border border-edge bg-card px-3 text-[13px] font-bold text-ink">Ubah</button>
          <button type="button" onClick={() => { segarkanTokenDrive(); void aturRencana(toko.id!); }} className="h-10 flex-none rounded-xl border-0 bg-accent px-3 text-[13px] font-bold text-white">Selesai</button>
        </div>
      ) : (
        <button type="button" onClick={() => setBuka(true)} className="flex h-12 items-center justify-center gap-2 rounded-[14px] border border-edge bg-card text-[14.5px] font-bold text-ink">
          <Icon n="calendar" s={18} /> Jadwalkan kunjungan
        </button>
      )}
      {buka && <LembarRencana toko={toko} tutup={() => setBuka(false)} />}
    </>
  );
}
