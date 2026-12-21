import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { App as Capp } from '@capacitor/app';
import { NavCtx, type Layar, type Nav, type Tab } from './lib/nav';
import { PosisiProvider } from './lib/posisi';
import { useLiveQuery } from 'dexie-react-hooks';
import { bacaGalatDb, bacaStatusDb, db, pantauDb } from './lib/db';
import { useSettings } from './lib/settings';
import Sambutan from './screens/Sambutan';
import { mulaiDrive } from './lib/drive';
import { BottomNav } from './components/ui';
import { GalatRekam, PilihToko, PitaRekam, TombolTambah } from './components/Rekaman';
import { pulihkanStatusRekam } from './lib/rekamStatus';
import Home from './screens/Home';
import Peta from './screens/Peta';
import DaftarToko from './screens/DaftarToko';
import Akun from './screens/Akun';
import Kunjungan from './screens/Kunjungan';
import Bayar from './screens/Bayar';
import Nota from './screens/Nota';
import TokoBaru from './screens/TokoBaru';
import DetailToko from './screens/DetailToko';

const TABS: Tab[] = ['home', 'peta', 'toko', 'akun'];
const isTab = (l: Layar): l is Extract<Layar, { n: Tab }> => (TABS as string[]).includes(l.n);

export default function App() {
  const s = useSettings();
  const nToko = useLiveQuery(() => db.toko.count(), []);
  const statusDb = useSyncExternalStore(pantauDb, bacaStatusDb);
  const [lama, setLama] = useState(false); // memuat lebih dari 6 detik
  useEffect(() => { const x = setTimeout(() => setLama(true), 6000); return () => clearTimeout(x); }, []);
  const [tumpuk, setTumpuk] = useState<Layar[]>([{ n: 'home' }]);
  const layar = tumpuk[tumpuk.length - 1];

  const [gelapSistem, setGelapSistem] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const f = () => setGelapSistem(mq.matches);
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, []);
  const gelap = s.tema === 'gelap' || (s.tema === 'sistem' && gelapSistem);
  useEffect(() => {
    const r = document.documentElement;
    r.classList.toggle('gelap', gelap);
    // aksen dilunakkan di mode gelap supaya teks aksen tetap terbaca
    r.style.setProperty('--accent', gelap ? `color-mix(in srgb, ${s.accent} 85%, white)` : s.accent);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', gelap ? '#0E0E11' : '#F4F6F8');
  }, [s.accent, gelap]);

  useEffect(() => { mulaiDrive(); void pulihkanStatusRekam(); }, []);

  const kembali = useCallback(() => {
    setTumpuk((t) => {
      const atas = t[t.length - 1];
      if (atas.n === 'nota' && atas.baru) return [{ n: 'home' }]; // nota baru selesai → kembali ke Hari ini, bukan ke layar hitung
      return t.length > 1 ? t.slice(0, -1) : t;
    });
  }, []);

  const nav = useMemo<Nav>(() => ({
    layar,
    buka: (l) => setTumpuk((t) => [...t, l]),
    ganti: (l) => setTumpuk((t) => [...t.slice(0, -1), l]),
    tab: (n, pilih) => setTumpuk([{ n, pilih } as Layar]),
    kembali,
  }), [layar, kembali]);

  useEffect(() => {
    const h = Capp.addListener('backButton', () => {
      setTumpuk((t) => {
        if (t.length > 1 || t[0].n !== 'home') { const a = t[t.length - 1]; return a.n === 'nota' && a.baru ? [{ n: 'home' }] : t.length > 1 ? t.slice(0, -1) : [{ n: 'home' }]; }
        void Capp.exitApp();
        return t;
      });
    });
    return () => { void h.then((x) => x.remove()); };
  }, []);

  let isi;
  switch (layar.n) {
    case 'home': isi = <Home />; break;
    case 'peta': isi = <Peta key={layar.pilih ?? 'peta'} pilih={layar.pilih} />; break;
    case 'toko': isi = <DaftarToko />; break;
    case 'akun': isi = <Akun />; break;
    case 'kunjungan': isi = <Kunjungan tokoId={layar.tokoId} />; break;
    case 'bayar': isi = <Bayar tokoId={layar.tokoId} items={layar.items} />; break;
    case 'nota': isi = <Nota key={layar.kunjunganId} kunjunganId={layar.kunjunganId} baru={layar.baru} />; break;
    case 'tokoBaru': isi = <TokoBaru />; break;
    case 'detailToko': isi = <DetailToko tokoId={layar.tokoId} />; break;
  }
  const scroll = isTab(layar) && layar.n !== 'peta';

  if (nToko === undefined) {
    if (statusDb !== 'buka' || lama) return <Tertahan galat={statusDb === 'galat' ? bacaGalatDb() : ''} />;
    return <div role="status" aria-label="Memuat" className="flex h-dvh items-center justify-center bg-surface"><div className="size-9 animate-spin rounded-full border-4 border-line border-t-accent" /></div>;
  }
  if (!s.sudahSambut && nToko === 0) return <PosisiProvider><Sambutan /></PosisiProvider>;

  return (
    <PosisiProvider>
      <NavCtx.Provider value={nav}>
        <div className="relative mx-auto flex h-dvh max-w-[480px] flex-col overflow-hidden bg-surface text-ink">
          <PitaRekam />
          <div className="relative min-h-0 flex-1">
            <main className={`h-full ${scroll ? 'overflow-y-auto' : 'overflow-hidden'}`}>{isi}</main>
            {isTab(layar) && layar.n !== 'akun' && <TombolTambah />}
          </div>
          {isTab(layar) && <BottomNav />}
          <PilihToko />
          <GalatRekam />
        </div>
      </NavCtx.Provider>
    </PosisiProvider>
  );
}

/** Database tertahan oleh Ider versi lama di tab lain, atau gagal dibuka. Data tidak hilang. */
function Tertahan({ galat }: { galat: string }) {
  return (
    <div className="mx-auto flex h-dvh max-w-[480px] flex-col justify-center gap-3 bg-surface px-7 text-ink">
      <p className="text-[19px] font-extrabold">{galat ? 'Data tidak bisa dibuka' : 'Ider sedang diperbarui'}</p>
      {galat ? (
        <p className="text-[14px] leading-relaxed text-sub">Muat ulang aplikasi. Kalau terulang, kirim pesan ini ke pembuat aplikasi: <span className="break-words text-bad-ink">{galat}</span></p>
      ) : (
        <>
          <p className="text-[14px] leading-relaxed text-sub">Ider versi lama masih terbuka di tab atau jendela lain dan menahan data. Datamu aman.</p>
          <ol className="list-decimal pl-5 text-[14px] leading-relaxed text-sub">
            <li>Tutup semua tab Ider di Chrome (ketuk tombol tab, lalu tutup tab Ider).</li>
            <li>Kalau Ider dipasang di layar utama, tutup juga jendelanya dari daftar aplikasi terbaru.</li>
            <li>Ketuk Muat ulang di bawah.</li>
          </ol>
          <p className="text-[12.5px] text-mute">Kalau masih begini, tutup Chrome sepenuhnya dari daftar aplikasi terbaru, lalu buka Ider lagi.</p>
        </>
      )}
      <button type="button" onClick={() => location.reload()} className="mt-2 h-12 rounded-[14px] border-0 bg-accent text-[15px] font-bold text-white">Muat ulang</button>
    </div>
  );
}
