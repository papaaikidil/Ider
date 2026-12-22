import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { KUNCI_MAPTILER } from '../config';

export type JenisPeta = 'peta' | 'satelit';
const KUNCI_JENIS = 'ider.jenisPeta';
const ATTR = '© MapTiler © OpenStreetMap';

// Satelit = foto udara + nama jalan (MapTiler "Satellite Hybrid"). Dicoba berurutan sampai ada yang tersedia.
const CALON_SATELIT = ['hybrid-v4/{z}/{x}/{y}.jpg', 'hybrid-v4/{z}/{x}/{y}.png', 'hybrid/{z}/{x}/{y}.jpg'];
let satelit = CALON_SATELIT[0];

const alamat = (jenis: JenisPeta) => {
  const k = encodeURIComponent(KUNCI_MAPTILER);
  return jenis === 'satelit'
    ? `https://api.maptiler.com/maps/${satelit}?key=${k}`
    : `https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key=${k}`;
};

/** Alamat tile + teks hak cipta, atau null bila kunci peta belum ditanam. */
export function tileAktif(jenis: JenisPeta = 'peta'): { url: string; attr: string } | null {
  if (!KUNCI_MAPTILER) return null;
  return { url: alamat(jenis), attr: ATTR };
}

export function jenisTersimpan(): JenisPeta {
  try { return localStorage.getItem(KUNCI_JENIS) === 'satelit' ? 'satelit' : 'peta'; } catch { return 'peta'; }
}

/** Pilihan Peta/Satelit, diingat di HP ini dan sama di semua layar peta. */
export function useJenisPeta(): [JenisPeta, (j: JenisPeta) => void] {
  const [jenis, setJenis] = useState<JenisPeta>(jenisTersimpan);
  useEffect(() => {
    const f = () => setJenis(jenisTersimpan());
    window.addEventListener('ider-jenis-peta', f);
    return () => window.removeEventListener('ider-jenis-peta', f);
  }, []);
  return [jenis, (j) => {
    try { localStorage.setItem(KUNCI_JENIS, j); } catch { /* abaikan */ }
    window.dispatchEvent(new Event('ider-jenis-peta'));
  }];
}

export type KeadaanPeta = 'cek' | 'ok' | 'ditolak' | 'gagal';
const hasil: Partial<Record<JenisPeta, Promise<KeadaanPeta>>> = {};

/** Muat satu tile percobaan: kunci yang ditolak MapTiler menampilkan gambar "Invalid key", jadi diperiksa lewat kode status. */
export function cekPeta(jenis: JenisPeta): Promise<KeadaanPeta> {
  if (!KUNCI_MAPTILER) return Promise.resolve('gagal');
  hasil[jenis] ??= (async () => {
    const coba = async () => (await fetch(alamat(jenis).replace('{z}/{x}/{y}', '5/25/16'), { cache: 'no-store' })).status;
    try {
      let st = await coba();
      // id atau format satelit tidak tersedia (404/400): coba calon berikutnya
      for (let i = 1; jenis === 'satelit' && (st === 404 || st === 400) && i < CALON_SATELIT.length; i++) { satelit = CALON_SATELIT[i]; st = await coba(); }
      return st === 403 || st === 401 ? 'ditolak' : st >= 200 && st < 300 ? 'ok' : 'gagal';
    } catch {
      delete hasil[jenis]; // tanpa sinyal: coba lagi nanti
      return 'gagal';
    }
  })();
  return hasil[jenis]!;
}

/** Hasil pemeriksaan peta untuk jenis yang dipilih. */
export function useKeadaanPeta(jenis: JenisPeta): KeadaanPeta {
  const [k, setK] = useState<KeadaanPeta>('cek');
  useEffect(() => {
    let aktif = true;
    setK('cek');
    void cekPeta(jenis).then((x) => { if (aktif) setK(x); });
    return () => { aktif = false; };
  }, [jenis]);
  return k;
}

/** Aplikasi Android (Capacitor) memuat peta dari alamat "localhost". */
export const diAplikasi = () => Capacitor.isNativePlatform();
