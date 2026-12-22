import type { HariIniToko } from '../lib/nota';

/** Tanda mencolok di daftar toko: hijau = sudah hari ini, jingga = dijadwalkan hari ini tapi belum. */
export function TandaHariIni({ h, jadwal }: { h?: HariIniToko; jadwal?: boolean }) {
  if (h) {
    return (
      <span className="inline-flex flex-none items-center gap-1 whitespace-nowrap rounded-full bg-[#15803D] px-2.5 py-1 text-[11.5px] font-extrabold text-white">
        <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5 9-10" /></svg>
        {h.jenis === 'ditagih' ? 'Sudah ditagih' : 'Sudah dititipi'}
      </span>
    );
  }
  if (!jadwal) return null;
  return <span className="inline-flex flex-none items-center whitespace-nowrap rounded-full bg-[#F59E0B] px-2.5 py-1 text-[11.5px] font-extrabold text-[#451A03]">Belum</span>;
}

/** Latar baris daftar untuk toko yang sudah dikerjakan hari ini. */
export const latarHariIni = (h?: HariIniToko) => (h ? 'bg-ok-soft shadow-[inset_5px_0_0_#15803D]' : 'bg-transparent');
