/** Palet warna aplikasi. Semua lolos kontras ≥ 4,5:1 dengan tulisan putih (tombol) dan latar putih (teks). */
export const PALET = [
  { nama: 'Marun Ider', warna: '#9F1239' },
  { nama: 'Merah bata', warna: '#B91C1C' },
  { nama: 'Jingga', warna: '#C2410C' },
  { nama: 'Cokelat', warna: '#92400E' },
  { nama: 'Magenta', warna: '#BE185D' },
  { nama: 'Ungu', warna: '#7C3AED' },
  { nama: 'Nila', warna: '#4338CA' },
  { nama: 'Biru', warna: '#1D4ED8' },
  { nama: 'Biru laut', warna: '#0369A1' },
  { nama: 'Toska', warna: '#0F766E' },
  { nama: 'Hijau', warna: '#15803D' },
  { nama: 'Abu batu', warna: '#475569' },
] as const;

export const AKSEN_BAWAAN = PALET[0].warna;

const keRgb = (h: string) => { const x = h.replace('#', ''); return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16)); };
const keHex = (c: number[]) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase();

function luminans(h: string): number {
  const [r, g, b] = keRgb(h).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Rasio kontras warna dengan putih. */
export const kontrasPutih = (h: string) => 1.05 / (luminans(h) + 0.05);

/** Warna pilihan sendiri digelapkan seperlunya supaya tulisan putih di atasnya tetap terbaca. */
export function amankanWarna(h: string): string {
  if (!/^#[0-9a-f]{6}$/i.test(h)) return AKSEN_BAWAAN;
  let c = keRgb(h);
  for (let i = 0; i < 40 && kontrasPutih(keHex(c)) < 4.5; i++) c = c.map((v) => v * 0.93);
  return keHex(c);
}

export const namaWarna = (h: string) => PALET.find((p) => p.warna.toLowerCase() === h.toLowerCase())?.nama;
