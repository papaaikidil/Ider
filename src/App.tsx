import { useCallback, useEffect, useMemo, useState } from 'react';
import { App as Capp } from '@capacitor/app';
import { NavCtx, type Layar, type Nav, type Tab } from './lib/nav';
import { PosisiProvider } from './lib/posisi';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './lib/db';
import { useSettings } from './lib/settings';
import Sambutan from './screens/Sambutan';
import { mulaiDrive } from './lib/drive';
import { BottomNav } from './components/ui';
import { PitaRekam } from './components/Rekaman';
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
    r.style.setProperty('--accent', gelap ? `color-mix(in srgb, ${s.accent} 72%, white)` : s.accent);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', gelap ? '#0B1220' : '#F4F6F8');
  }, [s.accent, gelap]);

  useEffect(() => { mulaiDrive(); }, []);

  const kembali = useCallback(() => {
    setTumpuk((t) => {
      const atas = t[t.length - 1];
      if (atas.n === 'nota') return [{ n: 'home' }]; // nota selesai → kembali ke Hari ini, bukan ke layar hitung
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
        if (t.length > 1 || t[0].n !== 'home') return t[t.length - 1].n === 'nota' ? [{ n: 'home' }] : t.length > 1 ? t.slice(0, -1) : [{ n: 'home' }];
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
    case 'nota': isi = <Nota kunjunganId={layar.kunjunganId} />; break;
    case 'tokoBaru': isi = <TokoBaru />; break;
    case 'detailToko': isi = <DetailToko tokoId={layar.tokoId} />; break;
  }
  const scroll = isTab(layar) && layar.n !== 'peta';

  if (nToko === undefined) {
    return <div role="status" aria-label="Memuat" className="flex h-dvh items-center justify-center bg-surface"><div className="size-9 animate-spin rounded-full border-4 border-line border-t-accent" /></div>;
  }
  if (!s.sudahSambut && nToko === 0) return <PosisiProvider><Sambutan /></PosisiProvider>;

  return (
    <PosisiProvider>
      <NavCtx.Provider value={nav}>
        <div className="mx-auto flex h-dvh max-w-[480px] flex-col overflow-hidden bg-surface text-ink">
          <PitaRekam bukaToko={(id) => nav.buka({ n: 'detailToko', tokoId: id })} />
          <main className={`min-h-0 flex-1 ${scroll ? 'overflow-y-auto' : 'overflow-hidden'}`}>{isi}</main>
          {isTab(layar) && <BottomNav />}
        </div>
      </NavCtx.Provider>
    </PosisiProvider>
  );
}

