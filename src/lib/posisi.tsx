import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Geolocation } from '@capacitor/geolocation';
import { native, type Posisi } from './perangkat';

/** mencari: belum dapat titik · ok: ada titik · ditolak: izin lokasi ditolak · mati: GPS/lokasi HP mati · galat: lainnya */
export type StatusLokasi = 'mencari' | 'ok' | 'ditolak' | 'mati' | 'galat';

interface Ctx { pos: Posisi | null; status: StatusLokasi; segarkan: () => Promise<void> }
const C = createContext<Ctx>({ pos: null, status: 'mencari', segarkan: async () => {} });

function jenisGalat(e: unknown): StatusLokasi {
  const kode = (e as { code?: number | string })?.code;
  const isi = `${(e as { message?: string })?.message ?? ''} ${String(kode ?? '')}`;
  if (kode === 1 || /denied|permission|izin/i.test(isi)) return 'ditolak';
  if (kode === 3 || /timeout|time out/i.test(isi)) return 'mencari'; // tetap mencari, sinyal GPS lemah
  if (kode === 2 || /disabled|not enabled|location services|unavailable|GLOC-000[78]/i.test(isi)) return 'mati';
  return 'galat';
}

/**
 * Lokasi sales dipantau terus selama aplikasi terbuka (bukan sekali saja), supaya titik biru di peta
 * mengikuti saat berpindah dan tetap muncul walau GPS baru siap belakangan. Dihentikan saat aplikasi
 * di latar untuk menghemat baterai.
 */
export function PosisiProvider({ children }: { children: ReactNode }) {
  const [pos, setPos] = useState<Posisi | null>(null);
  const [status, setStatus] = useState<StatusLokasi>('mencari');
  const id = useRef<string | null>(null);

  const henti = useCallback(async () => {
    const x = id.current; id.current = null;
    if (x) try { await Geolocation.clearWatch({ id: x }); } catch { /* abaikan */ }
  }, []);

  const mulai = useCallback(async (mintaIzin: boolean) => {
    try {
      if (native()) {
        let iz = await Geolocation.checkPermissions();
        const boleh = () => iz.location === 'granted' || iz.coarseLocation === 'granted';
        if (!boleh()) {
          if (!mintaIzin && iz.location === 'denied') { setStatus('ditolak'); return; }
          iz = await Geolocation.requestPermissions();
          if (!boleh()) { setStatus('ditolak'); return; }
        }
      }
      await henti();
      setStatus((s) => (s === 'ok' ? 'ok' : 'mencari'));
      id.current = await Geolocation.watchPosition({ enableHighAccuracy: true, timeout: 20_000, maximumAge: 10_000 }, (p, err) => {
        if (p) {
          setPos({ lat: p.coords.latitude, lng: p.coords.longitude, akurasi: p.coords.accuracy });
          setStatus('ok');
        } else if (err) {
          const j = jenisGalat(err);
          setStatus((s) => (j === 'mencari' && s === 'ok' ? 'ok' : j));
        }
      });
    } catch (e) {
      setStatus(jenisGalat(e));
    }
  }, [henti]);

  useEffect(() => {
    void mulai(true);
    const lihat = () => { if (document.visibilityState === 'visible') void mulai(false); else void henti(); };
    document.addEventListener('visibilitychange', lihat);
    return () => { document.removeEventListener('visibilitychange', lihat); void henti(); };
  }, [mulai, henti]);

  const segarkan = useCallback(() => mulai(true), [mulai]);
  return <C.Provider value={{ pos, status, segarkan }}>{children}</C.Provider>;
}
export const usePosisi = () => useContext(C);
