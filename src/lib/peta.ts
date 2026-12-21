import { KUNCI_MAPTILER } from '../config';

/** Alamat tile + teks hak cipta, atau null bila kunci peta belum ditanam. */
export function tileAktif(): { url: string; attr: string } | null {
  if (!KUNCI_MAPTILER) return null;
  return { url: `https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key=${encodeURIComponent(KUNCI_MAPTILER)}`, attr: '© MapTiler © OpenStreetMap' };
}
