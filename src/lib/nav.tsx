import { createContext, useContext } from 'react';
import type { ModeBayar, } from './hitung';

export type Tab = 'home' | 'peta' | 'toko' | 'akun';

export type Layar =
  | { n: Tab; pilih?: number }
  | { n: 'kunjungan'; tokoId: number }
  | { n: 'bayar'; tokoId: number; items: { produkId: number; nama: string; harga: number; lalu: number; ditemukan: number; rusak: number }[]; mode?: ModeBayar }
  | { n: 'nota'; kunjunganId: number; baru?: boolean }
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
