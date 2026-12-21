import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { ambilPosisi, type Posisi } from './perangkat';

interface Ctx { pos: Posisi | null; segarkan: () => Promise<void> }
const C = createContext<Ctx>({ pos: null, segarkan: async () => {} });

export function PosisiProvider({ children }: { children: ReactNode }) {
  const [pos, setPos] = useState<Posisi | null>(null);
  const segarkan = useCallback(async () => {
    try {
      setPos(await ambilPosisi());
    } catch {
      /* GPS mati atau izin ditolak: fitur jarak disembunyikan */
    }
  }, []);
  useEffect(() => { void segarkan(); }, [segarkan]);
  return <C.Provider value={{ pos, segarkan }}>{children}</C.Provider>;
}
export const usePosisi = () => useContext(C);
