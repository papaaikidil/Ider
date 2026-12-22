import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, hitungUlangToko, jadwalBerikut, siklusToko } from '../lib/db';
import { hariPendek, jam, nomorWa, rp } from '../lib/format';
import { labelStatus } from '../lib/status';
import { useNav } from '../lib/nav';
import { Field, HeaderBack, Icon, inputCls, Kartu, Pill, TombolKedua, TombolUtama, useBlobUrl } from '../components/ui';
import { CatatanDanRekaman } from '../components/Riwayat';
import { DaftarNota, tagihanBulanIni, TombolAksiToko, useNotaToko } from '../components/NotaToko';
import { KartuRencana } from '../components/Rencana';
import { useKembaliMenutup } from '../lib/kembali';
import { ambilFoto } from '../lib/perangkat';
import { lupakanLampiran, segarkanTokenDrive } from '../lib/drive';

export default function DetailToko({ tokoId }: { tokoId: number }) {
  const nav = useNav();
  const t = useLiveQuery(() => db.toko.get(tokoId), [tokoId]);
  const notas = useNotaToko(tokoId);
  const lama = useLiveQuery(() => db.kunjungan.where('tokoId').equals(tokoId).reverse().sortBy('waktu'), [tokoId]);
  const [lihatLama, setLihatLama] = useState(false);
  const foto = useBlobUrl(t?.foto);
  const [ubah, setUbah] = useState(false);
  const [fotoBaru, setFotoBaru] = useState<Blob | null>(); // undefined = tidak diubah, null = dihapus
  const [galatFoto, setGalatFoto] = useState('');
  const pratinjau = useBlobUrl(fotoBaru ?? undefined);
  useKembaliMenutup(ubah, () => setUbah(false)); // tombol kembali keluar dari mode ubah dulu
  const [f, setF] = useState({ nama: '', pemilik: '', hp: '', alamat: '', siklus: '' });
  if (!t || !notas) return null;

  const st = labelStatus(t);
  const bulanIni = tagihanBulanIni(notas);

  const mulaiUbah = () => { setFotoBaru(undefined); setGalatFoto(''); setF({ nama: t.nama, pemilik: t.pemilik, hp: t.hp, alamat: t.alamat, siklus: t.siklusHari ? String(t.siklusHari) : '' }); setUbah(true); };
  const gantiFoto = async (sumber: 'kamera' | 'galeri') => {
    setGalatFoto('');
    try { const b = await ambilFoto(sumber); if (b) setFotoBaru(b); } catch { setGalatFoto('Foto belum bisa diambil. Izinkan kamera/galeri lalu coba lagi.'); }
  };
  const simpanUbah = async () => {
    segarkanTokenDrive();
    await db.toko.update(tokoId, {
      nama: f.nama.trim() || t.nama, pemilik: f.pemilik.trim(), hp: f.hp.trim(), alamat: f.alamat.trim(), siklusHari: parseInt(f.siklus, 10) > 0 ? parseInt(f.siklus, 10) : undefined,
      ...(fotoBaru !== undefined ? { foto: fotoBaru ?? undefined } : {}),
    });
    if (fotoBaru !== undefined) lupakanLampiran(`foto-${tokoId}`); // cadangan Drive mengunggah foto yang baru
    await hitungUlangToko(tokoId); // jadwal nota lama tanpa tanggal tagih ikut jarak kunjungan
    setUbah(false);
  };

  const linkCls = 'flex h-12 items-center justify-center gap-1.5 rounded-xl border border-line bg-card text-[13.5px] font-bold text-ink no-underline';
  return (
    <div className="flex h-full flex-col">
      <HeaderBack judul={t.nama} sub={[t.pemilik, t.alamat].filter(Boolean).join(' · ') || undefined} />
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto *:shrink-0 px-4 pb-6">
        <div className="flex items-center gap-3">
          <div className="size-[76px] flex-none overflow-hidden rounded-[14px] bg-line text-center text-[11px] font-semibold text-sub">
            {foto ? <img src={foto} alt={`Foto depan ${t.nama}`} className="size-full object-cover" /> : <span className="flex size-full items-center justify-center">Foto depan</span>}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Pill bg={st.bg} fg={st.fg} className="!px-2 !py-[3px]">{st.teks}</Pill>
            {!t.aktif && <Pill bg="#F1F5F9" fg="#475569">Nonaktif</Pill>}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {[['Piutang', rp(t.piutang)], ['Barang di toko', rp(t.stokNilai)], ['Bulan ini', rp(bulanIni)]].map(([l, v]) => (
            <div key={l} className="flex flex-col gap-[3px] rounded-xl bg-field p-2.5"><p className="text-[11.5px] font-semibold text-sub">{l}</p><p className="whitespace-nowrap text-[clamp(12px,3.6vw,14px)] font-extrabold tracking-tight">{v}</p></div>
          ))}
        </div>
        {(t.kunjunganTerakhir || jadwalBerikut(t)) && (
          <p className="text-[12.5px] text-sub">
            {t.kunjunganTerakhir ? `Kunjungan terakhir ${hariPendek(t.kunjunganTerakhir)}` : ''}
            {t.kunjunganTerakhir && jadwalBerikut(t) ? ' · ' : ''}
            {jadwalBerikut(t) ? <b className="text-ink">Jadwal berikutnya {hariPendek(jadwalBerikut(t)!)}</b> : ''}
          </p>
        )}

        <div className="grid grid-cols-3 gap-2">
          <a href={t.hp ? `tel:${t.hp}` : undefined} aria-disabled={!t.hp} className={`${linkCls} ${t.hp ? '' : 'pointer-events-none opacity-40'}`}><Icon n="phone" /> Telepon</a>
          <a href={t.hp ? `https://wa.me/${nomorWa(t.hp)}` : undefined} target="_blank" rel="noopener noreferrer" aria-disabled={!t.hp} className={`${linkCls} ${t.hp ? '' : 'pointer-events-none opacity-40'}`}><Icon n="chat" /> WhatsApp</a>
          <a href={`https://www.google.com/maps/dir/?api=1&destination=${t.lat},${t.lng}&travelmode=driving`} target="_blank" rel="noopener noreferrer" className={linkCls}><Icon n="route" /> Rute</a>
        </div>

        {t.aktif && <TombolAksiToko tokoId={tokoId} />}
        {t.aktif && <KartuRencana toko={t} />}

        <DaftarNota tokoId={tokoId} notas={notas} siklus={siklusToko(t)} />

        <CatatanDanRekaman tokoId={tokoId} namaToko={t.nama} />

        {(lama?.length ?? 0) > 0 && (
          <section className="flex flex-col gap-2">
            <button type="button" onClick={() => setLihatLama(!lihatLama)} aria-expanded={lihatLama} className="flex h-10 items-center justify-between border-0 bg-transparent p-0 text-left">
              <span className="text-[14px] font-bold text-sub">Riwayat versi lama ({lama!.length})</span>
              <span className="text-[13px] font-bold text-accent">{lihatLama ? 'Tutup' : 'Lihat'}</span>
            </button>
            {lihatLama && (
              <div className="overflow-hidden rounded-2xl border border-line bg-card">
                {lama!.map((k, i) => (
                  <button key={k.id} type="button" onClick={() => nav.buka({ n: 'notaLama', kunjunganId: k.id! })} className={`flex w-full items-center justify-between gap-3 border-0 bg-transparent px-3.5 py-3 text-left ${i ? 'border-t border-line2' : ''}`}>
                    <div className="min-w-0"><p className="text-[14px] font-bold">{hariPendek(k.waktu)} · {jam(k.waktu)}</p><p className="truncate text-[12.5px] text-mute">{k.titipanAwal ? 'Titipan pertama' : `Tagihan ${rp(k.tagihan)}`}</p></div>
                    <Icon n="next" s={18} />
                  </button>
                ))}
              </div>
            )}
          </section>
        )}


        {ubah ? (
          <Kartu className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <p className="text-[13px] font-semibold text-sub">Foto depan toko</p>
              <div className="flex items-center gap-3">
                <div className="size-[88px] flex-none overflow-hidden rounded-[14px] bg-line text-center text-[11px] font-semibold text-sub">
                  {(fotoBaru === undefined ? foto : pratinjau) ? <img src={(fotoBaru === undefined ? foto : pratinjau)!} alt="Foto depan toko" className="size-full object-cover" /> : <span className="flex size-full items-center justify-center">Belum ada foto</span>}
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <button type="button" onClick={() => void gantiFoto('kamera')} className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-edge bg-card text-[13px] font-bold text-ink"><Icon n="camera" s={17} /> Ambil foto baru</button>
                  <button type="button" onClick={() => void gantiFoto('galeri')} className="h-10 rounded-xl border border-edge bg-card text-[13px] font-bold text-ink">Pilih dari galeri</button>
                </div>
              </div>
              {fotoBaru !== undefined && <p className="text-[12.5px] font-semibold text-accent">{fotoBaru ? 'Foto baru dipakai setelah Simpan.' : 'Foto dihapus setelah Simpan.'} <button type="button" onClick={() => setFotoBaru(undefined)} className="border-0 bg-transparent p-0 text-[12.5px] font-bold text-sub underline">Batalkan</button></p>}
              {fotoBaru === undefined && t.foto && <button type="button" onClick={() => setFotoBaru(null)} className="h-8 self-start border-0 bg-transparent p-0 text-[12.5px] font-bold text-bad-ink">Hapus foto</button>}
              {galatFoto && <p className="text-[12.5px] font-semibold text-bad-ink">{galatFoto}</p>}
            </div>
            <Field label="Nama toko"><input className={inputCls} value={f.nama} onChange={(e) => setF({ ...f, nama: e.target.value })} /></Field>
            <Field label="Nama pemilik"><input className={inputCls} value={f.pemilik} onChange={(e) => setF({ ...f, pemilik: e.target.value })} /></Field>
            <Field label="No. HP / WA"><input type="tel" className={inputCls} value={f.hp} onChange={(e) => setF({ ...f, hp: e.target.value })} /></Field>
            <Field label="Alamat"><input className={inputCls} value={f.alamat} onChange={(e) => setF({ ...f, alamat: e.target.value })} /></Field>
            <Field label="Jarak kunjungan (hari), kosong = ikut pengaturan"><input inputMode="numeric" className={inputCls} value={f.siklus} onChange={(e) => setF({ ...f, siklus: e.target.value.replace(/\D/g, '') })} /></Field>
            <div className="grid grid-cols-2 gap-2"><TombolKedua onClick={() => setUbah(false)}>Batal</TombolKedua><TombolUtama tinggi={48} onClick={() => void simpanUbah()}>Simpan</TombolUtama></div>
          </Kartu>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <TombolKedua onClick={mulaiUbah}>Ubah data</TombolKedua>
            <TombolKedua onClick={() => void db.toko.update(tokoId, { aktif: !t.aktif })}>{t.aktif ? 'Nonaktifkan' : 'Aktifkan lagi'}</TombolKedua>
          </div>
        )}
      </div>
    </div>
  );
}
