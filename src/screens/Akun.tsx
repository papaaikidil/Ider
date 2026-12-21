import { useEffect, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, ekspor, hapusSemua, hitungUlangSemua, impor, isiDataContoh } from '../lib/db';
import { rp } from '../lib/format';
import { setSettings, useSettings } from '../lib/settings';
import { amankanWarna, namaWarna, PALET } from '../lib/warna';
import { bagikanBerkas, bukaBerkas } from '../lib/perangkat';
import { usePosisi } from '../lib/posisi';
import { Field, Icon, inputCls, Kartu, TombolKedua, TombolUtama } from '../components/ui';
import { cadangkanKeDriveSekarang, daftarCadanganDrive, driveBisa, driveTersedia, hubungkanDrive, pulihkanDariDrive, putuskanDrive, siapkanDrive, useDrive, type BerkasCadangan } from '../lib/drive';

const Bagian = ({ judul, children, cat }: { judul: string; children: ReactNode; cat?: string }) => (
  <Kartu className="flex flex-col gap-3"><h2 className="text-[15px] font-bold">{judul}</h2>{children}{cat && <p className="text-[12px] leading-snug text-sub">{cat}</p>}</Kartu>
);

/** ider-cadangan-2026-12-21-sebelum-pulih-1634.json → "21 Des 2026 · sebelum pulih 16.34" */
function namaCadangan(n: string): string {
  const m = /(\d{4})-(\d{2})-(\d{2})(?:-sebelum-pulih-(\d{2})(\d{2}))?/.exec(n);
  if (!m) return n;
  const tgl = new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  return m[4] ? `${tgl} · sebelum pulih ${m[4]}.${m[5]}` : tgl;
}

export default function Akun() {
  const s = useSettings();
  const { pos } = usePosisi();
  const produk = useLiveQuery(() => db.produk.toArray(), []);
  const nToko = useLiveQuery(() => db.toko.count(), []);
  const [baru, setBaru] = useState({ nama: '', harga: '' });
  const [info, setInfo] = useState('');
  const [geser, setGeser] = useState(false);
  const drv = useDrive();
  const [daftarDrive, setDaftarDrive] = useState<BerkasCadangan[] | null>(null);
  useEffect(() => { if (driveTersedia()) void siapkanDrive(); }, []);

  const cadangkan = async () => {
    try {
      const blob = new Blob([await ekspor()], { type: 'application/json' });
      await bagikanBerkas(blob, `ider-cadangan-${new Date().toISOString().slice(0, 10)}.json`, 'Cadangan Ider');
      setSettings({ lastBackup: Date.now() });
      setInfo('Berkas cadangan dibuat. Simpan di Google Drive atau kirim ke diri sendiri.');
    } catch (e) {
      if (!(e instanceof Error && /abort|cancel/i.test(e.name + e.message))) setInfo('Cadangan gagal dibuat.');
    }
  };
  const pulihkan = async () => {
    const f = await bukaBerkas('application/json,.json');
    if (!f) return;
    if (!confirm('Memulihkan akan MENGGANTI semua data di HP ini dengan isi cadangan. Lanjut?')) return;
    try { await impor(await f.text()); setInfo('Data berhasil dipulihkan.'); } catch (e) { setInfo(e instanceof Error ? e.message : 'Cadangan tidak bisa dibaca.'); }
  };

  return (
    <div className="flex flex-col gap-3 px-4 pb-6 pt-4">
      <header className="pt-safe"><h1 className="text-[24px] font-extrabold tracking-[-0.02em]">Akun</h1></header>

      <Bagian judul="Profil & nota">
        <Field label="Nama kamu"><input className={inputCls} value={s.nama} onChange={(e) => setSettings({ nama: e.target.value })} placeholder="mis. Wildan" /></Field>
        <Field label="Nama usaha (tampil di nota)"><input className={inputCls} value={s.usaha} onChange={(e) => setSettings({ usaha: e.target.value })} /></Field>
        <Field label="No. HP (tampil di nota)"><input type="tel" className={inputCls} value={s.hp} onChange={(e) => setSettings({ hp: e.target.value })} /></Field>
        <Field label="Jarak kunjungan standar (hari)"><input inputMode="numeric" className={inputCls} value={String(s.siklus)} onChange={(e) => setSettings({ siklus: Math.max(1, parseInt(e.target.value.replace(/\D/g, ''), 10) || 1) })} onBlur={() => void hitungUlangSemua()} /></Field>
      </Bagian>

      <Bagian judul="Warna aplikasi">
        <div className="grid grid-cols-6 gap-2.5" role="radiogroup" aria-label="Warna aplikasi">
          {PALET.map((p) => {
            const pilih = s.accent.toLowerCase() === p.warna.toLowerCase();
            return (
              <button key={p.warna} type="button" role="radio" aria-checked={pilih} aria-label={p.nama} title={p.nama} onClick={() => { setSettings({ accent: p.warna }); setGeser(false); }}
                className="flex aspect-square items-center justify-center rounded-full border-0 text-white"
                style={{ background: p.warna, boxShadow: pilih ? `0 0 0 3px var(--c-card), 0 0 0 5px ${p.warna}` : undefined }}>
                {pilih && <Icon n="check" s={18} w={3} />}
              </button>
            );
          })}
        </div>
        <label className="flex h-12 items-center gap-3 rounded-xl border border-edge px-3">
          <input type="color" value={s.accent} aria-label="Pilih warna sendiri"
            onChange={(e) => { const aman = amankanWarna(e.target.value); setGeser(aman.toLowerCase() !== e.target.value.toLowerCase()); setSettings({ accent: aman }); }}
            className="size-8 flex-none cursor-pointer rounded-lg border-0 bg-transparent p-0" />
          <span className="text-[14px] font-bold">Pilih warna sendiri</span>
        </label>
        <p className="text-[13px] text-sub">Dipakai: <b className="text-accent">{namaWarna(s.accent) ?? 'Warna sendiri'}</b>{namaWarna(s.accent) === 'Marun Ider' ? ' (warna logo)' : ''}</p>
        {geser && <p className="text-[12.5px] text-sub">Warnanya sedikit digelapkan supaya tulisan putih di tombol tetap terbaca.</p>}
      </Bagian>

      <Bagian judul="Tampilan">
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Tema">
          {([['sistem', 'Ikut HP'], ['terang', 'Terang'], ['gelap', 'Gelap']] as const).map(([k, l]) => (
            <button key={k} type="button" role="radio" aria-checked={s.tema === k} onClick={() => setSettings({ tema: k })}
              className={`h-11 rounded-xl border text-[13px] font-bold ${s.tema === k ? 'border-accent bg-accent-soft text-accent' : 'border-edge bg-card'}`}>{l}</button>
          ))}
        </div>
      </Bagian>

      <Bagian judul="Produk & harga" cat="Harga ini dipakai saat menghitung tagihan. Mengubah harga tidak mengubah nota yang sudah dibuat.">
        {(produk ?? []).map((p) => (
          <div key={p.id} className="flex items-center gap-2">
            <p className={`min-w-0 flex-1 truncate text-[14px] font-bold ${p.aktif ? '' : 'text-mute line-through'}`}>{p.nama}</p>
            <input aria-label={`Harga ${p.nama}`} inputMode="numeric" value={rp(p.harga)} onFocus={(e) => e.target.select()}
              onChange={(e) => void db.produk.update(p.id!, { harga: parseInt(e.target.value.replace(/\D/g, ''), 10) || 0 })}
              className="box-border h-11 w-28 rounded-xl border border-edge px-3 text-right text-[14px] font-bold" />
            <button type="button" onClick={() => void db.produk.update(p.id!, { aktif: !p.aktif })} className="h-11 rounded-xl border border-edge bg-card px-3 text-[12.5px] font-bold">{p.aktif ? 'Aktif' : 'Mati'}</button>
          </div>
        ))}
        <div className="flex gap-2 border-t border-line2 pt-3">
          <input aria-label="Nama produk baru" placeholder="Nama produk" className={`${inputCls} flex-1`} value={baru.nama} onChange={(e) => setBaru({ ...baru, nama: e.target.value })} />
          <input aria-label="Harga produk baru" inputMode="numeric" placeholder="Harga" className="box-border h-12 w-28 rounded-xl border border-edge px-3 text-right text-[15px]" value={baru.harga} onChange={(e) => setBaru({ ...baru, harga: e.target.value.replace(/\D/g, '') })} />
        </div>
        <TombolKedua disabled={!baru.nama.trim() || !baru.harga} onClick={() => { void db.produk.add({ nama: baru.nama.trim(), harga: parseInt(baru.harga, 10), aktif: true }); setBaru({ nama: '', harga: '' }); }}>Tambah produk</TombolKedua>
      </Bagian>

      <Bagian judul="Cadangan data" cat="Semua data ikut: toko, foto, kunjungan, catatan, dan rekaman.">
        <p className="text-[13px] text-sub">{s.lastBackup ? `Terakhir: ${new Date(s.lastBackup).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}` : 'Belum pernah dicadangkan.'} · {nToko ?? 0} toko</p>

        {driveBisa() ? (
          <div className="flex flex-col gap-2.5 rounded-xl border border-line p-3">
            <p className="text-[14px] font-bold">Otomatis ke Google Drive</p>
            {!s.driveTerhubung && !driveTersedia() && (
              <p className="text-[12.5px] leading-snug text-sub">Belum dipasang di versi ini. Sementara, buat berkas cadangan di bawah lalu simpan ke Drive.</p>
            )}
            {!s.driveTerhubung && driveTersedia() && (
              <>
                <TombolUtama tinggi={48} disabled={!drv.siap || drv.sibuk} onClick={() => void hubungkanDrive()}>{drv.siap ? 'Hubungkan Google Drive' : 'Menyiapkan Google…'}</TombolUtama>
                <p className="text-[12px] leading-snug text-mute">Ider hanya bisa melihat berkas cadangan buatannya sendiri, bukan isi Drive lainnya.</p>
              </>
            )}
            {s.driveTerhubung && (
              <>
                <p className="text-[13px] text-sub">Akun: <b className="text-ink">{s.driveEmail || 'Google'}</b><br />{drv.sibuk ? 'Sedang mencadangkan…' : drv.tertunda ? 'Ada perubahan yang belum dicadangkan.' : s.driveTerakhir ? `Terakhir ke Drive: ${new Date(s.driveTerakhir).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}` : ''}</p>
                <div className="grid grid-cols-2 gap-2">
                  <TombolKedua disabled={drv.sibuk} onClick={() => void cadangkanKeDriveSekarang()}>Cadangkan</TombolKedua>
                  <TombolKedua disabled={drv.sibuk} onClick={() => void daftarCadanganDrive().then((x) => x && setDaftarDrive(x))}>Pulihkan dari Drive</TombolKedua>
                </div>
                {daftarDrive && (
                  <div className="flex flex-col overflow-hidden rounded-xl border border-line">
                    {daftarDrive.length === 0 && <p className="p-3 text-[13px] text-sub">Belum ada cadangan di Drive.</p>}
                    {daftarDrive.map((f, i) => (
                      <div key={f.id} className={`flex items-center justify-between gap-2 px-3 py-2 ${i ? 'border-t border-line2' : ''}`}>
                        <div className="min-w-0"><p className="truncate text-[13px] font-bold">{namaCadangan(f.name)}</p><p className="text-[11.5px] text-mute">{new Date(f.modifiedTime).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}{f.size ? ` · ${Math.max(1, Math.round(Number(f.size) / 1024))} KB` : ''}</p></div>
                        <button type="button" disabled={drv.sibuk} onClick={() => {
                          if (!confirm('Data di HP ini akan DIGANTI dengan cadangan ini. Keadaan sekarang disimpan dulu ke Drive. Lanjut?')) return;
                          void pulihkanDariDrive(f.id).then((ok) => { if (ok) { setDaftarDrive(null); setInfo('Data berhasil dipulihkan dari Drive.'); } });
                        }} className="h-9 flex-none rounded-lg border border-edge bg-card px-3 text-[12.5px] font-bold">Pulihkan</button>
                      </div>
                    ))}
                  </div>
                )}
                <button type="button" onClick={() => { if (confirm('Putuskan Google Drive? Cadangan yang sudah ada di Drive tidak dihapus.')) { putuskanDrive(); setDaftarDrive(null); } }}
                  className="h-9 self-start border-0 bg-transparent p-0 text-[12.5px] font-bold text-bad-ink">Putuskan Google Drive</button>
              </>
            )}
            {drv.pesan && <p className="rounded-lg bg-bad-soft p-2.5 text-[12.5px] text-bad-ink">{drv.pesan}</p>}
          </div>
        ) : (
          <p className="text-[12.5px] leading-snug text-sub">Cadangan otomatis ke Drive ada di versi web Ider. Di aplikasi ini, ketuk Buat cadangan lalu pilih Google Drive.</p>
        )}

        <p className="pt-1 text-[13px] font-bold">Berkas cadangan</p>
        <div className="grid grid-cols-2 gap-2"><TombolKedua onClick={() => void cadangkan()}>Buat cadangan</TombolKedua><TombolKedua onClick={() => void pulihkan()}>Pulihkan</TombolKedua></div>
        {info && <p className="rounded-xl bg-accent-soft p-3 text-[13px]">{info}</p>}
      </Bagian>

      {(nToko ?? 0) === 0 && (
        <Bagian judul="Coba aplikasi" cat="Mengisi 6 toko dan 4 produk contoh di sekitar lokasimu.">
          <TombolKedua onClick={() => void isiDataContoh(pos ?? { lat: -8.0654, lng: 111.9025 })}>Isi data contoh</TombolKedua>
        </Bagian>
      )}
      {(nToko ?? 0) > 0 && (
        <Bagian judul="Mulai dari awal" cat="Menghapus semua toko, produk, stok, kunjungan, catatan, foto, dan rekaman di HP ini. Buat cadangan dulu kalau datanya asli.">
          <button type="button" className="h-12 rounded-xl border border-bad bg-card text-[14px] font-bold text-bad-ink"
            onClick={() => { if (confirm('Hapus SEMUA data di HP ini? Ini tidak bisa dibatalkan.')) void hapusSemua().then(() => setInfo('Semua data sudah dihapus.')); }}>Hapus semua data</button>
        </Bagian>
      )}
      <p className="text-center text-[12px] text-mute">Ider 0.4 · data tersimpan di HP ini</p>
    </div>
  );
}
