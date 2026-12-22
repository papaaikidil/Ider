import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { rp } from '../lib/format';
import { kejadianOmset } from '../lib/omset';
import { ambilFoto } from '../lib/perangkat';
import { useNav } from '../lib/nav';
import { setSettings, useSettings } from '../lib/settings';
import { Field, Icon, inputCls, Kartu } from '../components/ui';

const keDataUrl = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsDataURL(b); });

/** Profil sales: data diri dan ringkasan kerja sejak awal memakai aplikasi. */
export default function Profil() {
  const s = useSettings();
  const nav = useNav();
  const toko = useLiveQuery(() => db.toko.toArray(), []);
  const data = useLiveQuery(async () => ({ notas: await db.nota.toArray(), kunjungan: await db.kunjungan.toArray(), bayar: await db.bayar.toArray() }), []);
  const [galat, setGalat] = useState('');

  const gantiFoto = async (sumber: 'kamera' | 'galeri') => {
    setGalat('');
    try { const b = await ambilFoto(sumber); if (b) setSettings({ fotoProfil: await keDataUrl(b) }); } catch { setGalat('Foto belum bisa diambil. Izinkan kamera/galeri lalu coba lagi.'); }
  };

  const kej = data ? kejadianOmset(data.notas, data) : [];
  const jumlah = (j: 'jual' | 'masuk') => kej.filter((k) => k.jenis === j).reduce((a, k) => a + k.nilai, 0);
  const awal = Math.min(...(toko ?? []).map((t) => t.dibuat), ...(data?.notas ?? []).filter((n) => !n.saldoAwal).map((n) => n.dibuat), ...kej.map((k) => k.waktu));
  const aktif = (toko ?? []).filter((t) => t.aktif).length;
  const nonaktif = (toko ?? []).length - aktif;
  const tombol = 'flex h-10 items-center justify-center gap-1.5 rounded-xl border border-edge bg-card px-3.5 text-[13px] font-bold text-ink';

  return (
    <div className="flex flex-col gap-3 px-4 pb-6 pt-4">
      <header className="pt-safe"><h1 className="text-[24px] font-extrabold tracking-[-0.02em]">Profil</h1></header>

      <Kartu className="flex flex-col items-center gap-3">
        <div className="flex size-28 items-center justify-center overflow-hidden rounded-full bg-accent-soft text-[40px] font-extrabold text-accent">
          {s.fotoProfil ? <img src={s.fotoProfil} alt="Foto profil" className="size-full object-cover" /> : (s.nama || 'I')[0].toUpperCase()}
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" onClick={() => void gantiFoto('kamera')} className={tombol}><Icon n="camera" s={17} /> Kamera</button>
          <button type="button" onClick={() => void gantiFoto('galeri')} className={tombol}>Pilih dari galeri</button>
        </div>
        {s.fotoProfil && <button type="button" onClick={() => setSettings({ fotoProfil: '' })} className="h-8 border-0 bg-transparent p-0 text-[12.5px] font-bold text-bad-ink">Hapus foto</button>}
        {galat && <p className="text-[12.5px] font-semibold text-bad-ink">{galat}</p>}
      </Kartu>

      <div className="grid grid-cols-2 gap-3">
        <Kartu className="flex flex-col gap-1">
          <p className="text-[12.5px] font-semibold text-sub">Toko dihandle</p>
          <p className="text-[24px] font-extrabold">{aktif}</p>
          <p className="text-[12px] text-mute">{nonaktif ? `${nonaktif} toko nonaktif` : 'toko aktif'}</p>
        </Kartu>
        <button type="button" onClick={() => nav.buka({ n: 'omset' })} className="flex flex-col items-start gap-1 rounded-2xl border border-line bg-card p-4 text-left text-ink">
          <p className="text-[12.5px] font-semibold text-sub">Total omset</p>
          <p className="whitespace-nowrap text-[clamp(16px,5vw,21px)] font-extrabold">{rp(jumlah('jual'))}</p>
          <p className="text-[12px] text-mute">{Number.isFinite(awal) ? `sejak ${new Date(awal).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}` : 'belum ada data'}</p>
        </button>
      </div>
      <p className="px-1 text-[12px] leading-snug text-sub">Omset = nilai barang laku dari semua penagihan. Uang yang sudah diterima: <b className="text-ink">{rp(jumlah('masuk'))}</b>.</p>

      <Kartu className="flex flex-col gap-3">
        <Field label="Nama"><input className={inputCls} value={s.nama} onChange={(e) => setSettings({ nama: e.target.value })} placeholder="mis. Wildan" /></Field>
        <Field label="No. HP (tampil di nota)"><input type="tel" className={inputCls} value={s.hp} onChange={(e) => setSettings({ hp: e.target.value })} placeholder="08…" /></Field>
        <Field label="Alamat"><textarea rows={2} value={s.alamat} onChange={(e) => setSettings({ alamat: e.target.value })} placeholder="mis. Jl. Mawar No. 12" className="box-border w-full resize-y rounded-xl border border-edge bg-card px-3.5 py-3 text-[15px] text-ink" /></Field>
      </Kartu>
    </div>
  );
}
