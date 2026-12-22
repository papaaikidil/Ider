import { statusKunjungan, type HariIniToko, type StatusKunjungan } from '../lib/nota';

/** Lima label kunjungan hari ini, masing-masing satu warna (permintaan pemilik). */
export const TANDA: Record<StatusKunjungan | 'belum', { teks: string; warna: string; tinta: string }> = {
  belum: { teks: 'Belum dikunjungi', warna: '#F59E0B', tinta: '#451A03' },
  belumBayar: { teks: 'Sudah dikunjungi, belum bayar', warna: '#DC2626', tinta: '#fff' },
  cicil: { teks: 'Sudah dikunjungi, cicil bayar', warna: '#2563EB', tinta: '#fff' },
  lunas: { teks: 'Sudah dikunjungi, bayar lunas', warna: '#15803D', tinta: '#fff' },
  menolak: { teks: 'Sudah dikunjungi, menolak dititipin', warna: '#7C3AED', tinta: '#fff' },
};

/** Tanda mencolok di daftar toko. Toko di luar jadwal yang belum dikunjungi tidak diberi tanda. */
export function TandaHariIni({ h, jadwal }: { h?: HariIniToko; jadwal?: boolean }) {
  if (!h && !jadwal) return null;
  const t = TANDA[h ? statusKunjungan(h) : 'belum'];
  return <span className="inline-flex max-w-full self-start rounded-lg px-2 py-0.5 text-left text-[11.5px] font-extrabold leading-snug" style={{ background: t.warna, color: t.tinta }}>{t.teks}</span>;
}

/** Latar dan garis tepi baris daftar, sewarna dengan labelnya. */
export const gayaHariIni = (h?: HariIniToko) => {
  if (!h) return undefined;
  const { warna } = TANDA[statusKunjungan(h)];
  return { background: `color-mix(in srgb, ${warna} 13%, transparent)`, boxShadow: `inset 5px 0 0 ${warna}` };
};
