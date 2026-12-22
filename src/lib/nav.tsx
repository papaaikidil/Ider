import { createContext, useContext } from 'react';

export type Tab = 'home' | 'peta' | 'toko' | 'akun' | 'atur';

export type Layar =
  | { n: Tab; pilih?: number }
  | { n: 'titip'; tokoId: number; notaId?: number } // titip barang baru, atau ubah titipan nota yang belum ditagih
  | { n: 'tagih'; notaId: number } // penagihan di nota yang sama
  | { n: 'nota'; notaId: number; baru?: boolean }
  | { n: 'notaLama'; kunjunganId: number } // catatan kunjungan versi lama (hanya baca)
  | { n: 'ringkasan'; jenis: 'telat' | 'titip' } // daftar toko dari kartu Beranda
  | { n: 'omset' } // omset hari ini + riwayat harian/mingguan/bulanan/tahunan
  | { n: 'tokoBaru' }
  | { n: 'detailToko'; tokoId: number };

export interface Nav {
  layar: Layar;
  buka: (l: Layar) => void; // tumpuk layar baru
  ganti: (l: Layar) => void; // ganti layar teratas
  tab: (t: Tab, pilih?: number) => void; // pindah tab, kosongkan tumpukan
  kembali: () => void;
}

export const NavCtx = createContext<Nav>(null as unknown as Nav);
export const useNav = () => useContext(NavCtx);
