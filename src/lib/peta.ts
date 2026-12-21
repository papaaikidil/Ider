import type { Settings } from './settings';

export const PENYEDIA = [
  { id: 'maptiler', nama: 'MapTiler', info: 'Paket gratis cukup untuk pemakaian pribadi. Daftar di maptiler.com, lalu salin kunci API.' },
  { id: 'stadia', nama: 'Stadia Maps', info: 'Daftar di stadiamaps.com, buat properti, lalu salin kunci API.' },
  { id: 'sendiri', nama: 'Alamat sendiri', info: 'Tempel alamat tile dari server yang kamu pakai.' },
] as const;

/** Alamat tile + teks hak cipta yang berlaku, atau null bila peta belum diatur. */
export function tileAktif(s: Pick<Settings, 'petaPenyedia' | 'petaKunci' | 'tileUrl' | 'tileAttribution'>): { url: string; attr: string } | null {
  const k = encodeURIComponent(s.petaKunci.trim());
  if (s.petaPenyedia === 'maptiler' && k) return { url: `https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key=${k}`, attr: '© MapTiler © OpenStreetMap' };
  if (s.petaPenyedia === 'stadia' && k) return { url: `https://tiles.stadiamaps.com/tiles/alidade_smooth/{z}/{x}/{y}{r}.png?api_key=${k}`, attr: '© Stadia Maps © OpenMapTiles © OpenStreetMap' };
  if (s.petaPenyedia === 'sendiri' && s.tileUrl.trim()) return { url: s.tileUrl.trim(), attr: s.tileAttribution };
  return null;
}
