import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { rp } from '../lib/format';
import { kejadianOmset, totalOmset } from '../lib/omset';
import { ambilFoto } from '../lib/perangkat';
import { useNav } from '../lib/nav';
import { setSettings, useSettings } from '../lib/settings';
import { Icon, Kartu } from '../components/ui';
import { useKembaliMenutup } from '../lib/kembali';

const keDataUrl = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsDataURL(b); });

/** Satu isian profil: tampil sebagai tulisan, baru bisa diketik setelah tombol Ubah di kanan diketuk. */
function Baris({ label, nilai, contoh, jenis, onSimpan }: { label: string; nilai: string; contoh: string; jenis?: 'tel' | 'panjang'; onSimpan: (v: string) => void }) {
  const [teks, setTeks] = useState<string>(); // undefined = tidak sedang diubah
  const ubah = teks !== undefined;
  useKembaliMenutup(ubah, () => setTeks(undefined)); // tombol kembali membatalkan ubah
  const simpan = () => { onSimpan((teks ?? '').trim()); setTeks(undefined); };
  const kotak = 'box-border w-full rounded-xl border border-edge bg-card px-3.5 text-[15px] text-ink';
  return (
    <div className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="text-[12.5px] font-semibold text-sub">{label}</p>
          {!ubah && <p className={`whitespace-pre-wrap break-words text-[15.5px] ${nilai ? 'font-bold' : 'text-mute'}`}>{nilai || 'Belum diisi'}</p>}
        </div>
        {!ubah && <button type="button" aria-label={`Ubah ${label}`} onClick={() => setTeks(nilai)} className="h-10 flex-none rounded-xl border border-edge bg-card px-4 text-[13px] font-bold text-accent">Ubah</button>}
      </div>
      {ubah && (
        <>
          {jenis === 'panjang'
            ? <textarea autoFocus rows={2} aria-label={label} value={teks} placeholder={contoh} onChange={(e) => setTeks(e.target.value)} className={`${kotak} resize-y py-3`} />
            : <input autoFocus type={jenis ?? 'text'} aria-label={label} value={teks} placeholder={contoh} onChange={(e) => setTeks(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') simpan(); }} className={`${kotak} h-12`} />}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setTeks(undefined)} className="h-10 rounded-xl border border-edge bg-card px-4 text-[13px] font-bold text-ink">Batal</button>
            <button type="button" onClick={simpan} className="h-10 rounded-xl border-0 bg-accent px-5 text-[13px] font-bold text-white">Simpan</button>
          </div>
        </>
      )}
    </div>
  );
}

/** Profil sales: data diri dan ringkasan kerja sejak awal memakai aplikasi. */
export default function Profil() {
  const s = useSettings();
  const nav = useNav();
  const toko = useLiveQuery(() => db.toko.toArray(), []);
  const notas = useLiveQuery(() => db.nota.toArray(), []);
  const [galat, setGalat] = useState('');

  const gantiFoto = async (sumber: 'kamera' | 'galeri') => {
    setGalat('');
    try { const b = await ambilFoto(sumber); if (b) setSettings({ fotoProfil: await keDataUrl(b) }); } catch { setGalat('Foto belum bisa diambil. Izinkan kamera/galeri lalu coba lagi.'); }
  };

  const kej = kejadianOmset(notas ?? []);
  const omset = totalOmset(notas ?? []);
  const awal = Math.min(...(toko ?? []).map((t) => t.dibuat), ...(notas ?? []).filter((n) => !n.saldoAwal).map((n) => n.dibuat), ...kej.map((k) => k.waktu));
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

      <Kartu className="flex items-center justify-between gap-3">
        <p className="text-[13px] font-semibold text-sub">Toko dihandle</p>
        <p className="text-right text-[22px] font-extrabold leading-tight">{aktif}<span className="ml-1.5 text-[12px] font-semibold text-mute">{nonaktif ? `aktif · ${nonaktif} nonaktif` : 'toko aktif'}</span></p>
      </Kartu>

      <button type="button" onClick={() => nav.buka({ n: 'omset' })} className="flex flex-col items-start gap-1 rounded-2xl border border-line bg-card p-4 text-left text-ink">
        <p className="text-[12.5px] font-semibold text-sub">Omset keseluruhan</p>
        <p className="text-[26px] font-extrabold">{rp(omset.keseluruhan)}</p>
        <p className="text-[12px] text-mute">{Number.isFinite(awal) ? `sejak ${new Date(awal).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })} · ketuk untuk riwayat penjualan` : 'belum ada data'}</p>
      </button>
      <div className="grid grid-cols-2 gap-3">
        <Kartu className="flex flex-col gap-1">
          <p className="text-[12.5px] font-semibold text-sub">Sudah tertagih</p>
          <p className="whitespace-nowrap text-[clamp(15px,4.6vw,19px)] font-extrabold text-ok-ink">{rp(omset.diterima)}</p>
          <p className="text-[12px] leading-snug text-mute">uang sudah diterima</p>
        </Kartu>
        <Kartu className="flex flex-col gap-1">
          <p className="text-[12.5px] font-semibold text-sub">Belum tertagih</p>
          <p className="whitespace-nowrap text-[clamp(15px,4.6vw,19px)] font-extrabold text-bad-ink">{rp(omset.belum)}</p>
          <p className="text-[12px] leading-snug text-mute">barang di toko + sisa bayar</p>
        </Kartu>
      </div>
      <p className="px-1 text-[12px] leading-snug text-sub">Belum tertagih = barang di toko <b className="whitespace-nowrap text-ink">{rp(omset.titipan)}</b> (laku maupun belum) + sisa tagihan <b className="whitespace-nowrap text-ink">{rp(omset.piutang)}</b>. Barang yang tidak laku bisa kembali, jadi angka ini belum pasti jadi uang.</p>

      <Kartu className="flex flex-col [&>*+*]:border-t [&>*+*]:border-line2">
        <Baris label="Nama" nilai={s.nama} contoh="mis. Wildan" onSimpan={(v) => setSettings({ nama: v })} />
        <Baris label="No. HP (tampil di nota)" nilai={s.hp} contoh="08…" jenis="tel" onSimpan={(v) => setSettings({ hp: v })} />
        <Baris label="Alamat" nilai={s.alamat} contoh="mis. Jl. Mawar No. 12" jenis="panjang" onSimpan={(v) => setSettings({ alamat: v })} />
      </Kartu>
    </div>
  );
}
