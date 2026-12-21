import { useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, ekspor, hapusSemua, impor, isiDataContoh } from '../lib/db';
import { rp } from '../lib/format';
import { AKSEN, setSettings, useSettings } from '../lib/settings';
import { bagikanBerkas, bukaBerkas } from '../lib/perangkat';
import { usePosisi } from '../lib/posisi';
import { PENYEDIA, tileAktif } from '../lib/peta';
import { Field, inputCls, Kartu, TombolKedua } from '../components/ui';

const Bagian = ({ judul, children, cat }: { judul: string; children: ReactNode; cat?: string }) => (
  <Kartu className="flex flex-col gap-3"><h2 className="text-[15px] font-bold">{judul}</h2>{children}{cat && <p className="text-[12px] leading-snug text-sub">{cat}</p>}</Kartu>
);

export default function Akun() {
  const s = useSettings();
  const { pos } = usePosisi();
  const produk = useLiveQuery(() => db.produk.toArray(), []);
  const nToko = useLiveQuery(() => db.toko.count(), []);
  const [baru, setBaru] = useState({ nama: '', harga: '' });
  const [info, setInfo] = useState('');

  const cadangkan = async () => {
    try {
      const blob = new Blob([await ekspor()], { type: 'application/json' });
      await bagikanBerkas(blob, `ider-cadangan-${new Date().toISOString().slice(0, 10)}.json`, 'Cadangan Ider');
      setSettings({ lastBackup: Date.now() });
      setInfo('Cadangan dibuat. Simpan berkasnya di Google Drive atau kirim ke diri sendiri.');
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
        <Field label="Jarak kunjungan standar (hari)"><input inputMode="numeric" className={inputCls} value={String(s.siklus)} onChange={(e) => setSettings({ siklus: Math.max(1, parseInt(e.target.value.replace(/\D/g, ''), 10) || 1) })} /></Field>
      </Bagian>

      <Bagian judul="Warna aplikasi">
        <div className="flex gap-3">
          {AKSEN.map((c) => (
            <button key={c} type="button" aria-label={`Warna ${c}`} aria-pressed={s.accent === c} onClick={() => setSettings({ accent: c })}
              className="size-11 rounded-full border-4 border-card" style={{ background: c, boxShadow: s.accent === c ? `0 0 0 3px ${c}` : '0 0 0 1px #CBD5E1' }} />
          ))}
        </div>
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

      <Bagian judul="Transkrip & ringkasan rekaman" cat="Rekaman dikirim ke server AI milikmu sendiri (Cloudflare Worker) untuk diubah jadi teks dan diringkas. Cara pasangnya ada di folder worker/ pada repo. Tanpa ini, rekaman tetap tersimpan di HP.">
        <Field label="Alamat server"><input className={inputCls} value={s.aiUrl} onChange={(e) => setSettings({ aiUrl: e.target.value.trim() })} placeholder="https://ider-ai.namamu.workers.dev" /></Field>
        <Field label="Kata sandi server"><input type="password" autoComplete="off" className={inputCls} value={s.aiToken} onChange={(e) => setSettings({ aiToken: e.target.value })} /></Field>
      </Bagian>

      <Bagian judul="Peta dasar" cat={PENYEDIA.find((x) => x.id === s.petaPenyedia)?.info ?? 'Pilih penyedia gambar peta. Server tile resmi OpenStreetMap tidak boleh dipakai untuk aplikasi seperti ini.'}>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Penyedia peta">
          {PENYEDIA.map((x) => (
            <button key={x.id} type="button" role="radio" aria-checked={s.petaPenyedia === x.id} onClick={() => setSettings({ petaPenyedia: x.id })}
              className={`h-11 rounded-xl border px-1 text-[12.5px] font-bold ${s.petaPenyedia === x.id ? 'border-accent bg-accent-soft text-accent' : 'border-edge bg-card'}`}>{x.nama}</button>
          ))}
        </div>
        {(s.petaPenyedia === 'maptiler' || s.petaPenyedia === 'stadia') && (
          <Field label="Kunci API"><input className={inputCls} autoComplete="off" value={s.petaKunci} onChange={(e) => setSettings({ petaKunci: e.target.value.trim() })} placeholder="tempel kunci di sini" /></Field>
        )}
        {s.petaPenyedia === 'sendiri' && (<>
          <Field label="Alamat tile"><input className={inputCls} value={s.tileUrl} onChange={(e) => setSettings({ tileUrl: e.target.value.trim() })} placeholder="https://…/{z}/{x}/{y}.png" /></Field>
          <Field label="Teks hak cipta peta"><input className={inputCls} value={s.tileAttribution} onChange={(e) => setSettings({ tileAttribution: e.target.value })} placeholder="© penyedia peta" /></Field>
        </>)}
        <p className="text-[12.5px] font-semibold text-sub">{tileAktif(s) ? 'Peta aktif. Buka tab Peta untuk melihatnya.' : 'Peta belum aktif.'}</p>
      </Bagian>

      <Bagian judul="Cadangan data" cat="Cadangan otomatis ke Google Drive menyusul. Sementara ini buat cadangan manual, lalu simpan berkasnya di Drive. Semua data (toko, foto, rekaman) ikut.">
        <p className="text-[13px] text-sub">{s.lastBackup ? `Terakhir: ${new Date(s.lastBackup).toLocaleString('id-ID')}` : 'Belum pernah dicadangkan.'} · {nToko ?? 0} toko</p>
        <div className="grid grid-cols-2 gap-2"><TombolKedua onClick={() => void cadangkan()}>Buat cadangan</TombolKedua><TombolKedua onClick={() => void pulihkan()}>Pulihkan</TombolKedua></div>
        {info && <p className="rounded-xl bg-accent-soft p-3 text-[13px]">{info}</p>}
      </Bagian>

      {(nToko ?? 0) === 0 && (
        <Bagian judul="Coba aplikasi" cat="Mengisi 6 toko dan 4 produk contoh di sekitar lokasimu.">
          <TombolKedua onClick={() => void isiDataContoh(pos ?? { lat: -8.0654, lng: 111.9025 })}>Isi data contoh</TombolKedua>
        </Bagian>
      )}
      {(nToko ?? 0) > 0 && (
        <Bagian judul="Mulai dari awal" cat="Menghapus semua toko, produk, stok, kunjungan, foto, dan rekaman di HP ini. Buat cadangan dulu kalau datanya asli.">
          <button type="button" className="h-12 rounded-xl border border-bad bg-card text-[14px] font-bold text-bad-ink"
            onClick={() => { if (confirm('Hapus SEMUA data di HP ini? Ini tidak bisa dibatalkan.')) void hapusSemua().then(() => setInfo('Semua data sudah dihapus.')); }}>Hapus semua data</button>
        </Bagian>
      )}
      <p className="text-center text-[12px] text-mute">Ider 0.1 · data tersimpan di HP ini</p>
    </div>
  );
}
