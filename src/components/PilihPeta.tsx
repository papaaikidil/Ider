import { diAplikasi, type JenisPeta, type KeadaanPeta } from '../lib/peta';

/** Tombol ganti Peta ⇄ Satelit (foto udara + nama jalan). */
export function TombolJenisPeta({ jenis, onUbah, kecil = false }: { jenis: JenisPeta; onUbah: (j: JenisPeta) => void; kecil?: boolean }) {
  const ke: JenisPeta = jenis === 'satelit' ? 'peta' : 'satelit';
  return (
    <button type="button" onClick={() => onUbah(ke)} aria-label={ke === 'satelit' ? 'Tampilkan foto satelit' : 'Tampilkan peta jalan'}
      className={`flex items-center gap-1.5 rounded-xl border-0 bg-card font-bold text-ink shadow-[0_2px_10px_rgba(15,23,42,0.2)] ${kecil ? 'h-9 px-2.5 text-[12px]' : 'h-11 px-3 text-[13px]'}`}>
      <span aria-hidden="true" className={`block flex-none overflow-hidden rounded-md ${kecil ? 'size-5' : 'size-6'}`}
        style={{ background: ke === 'satelit' ? 'linear-gradient(135deg,#3f5f2f 0%,#6b7f4a 45%,#8c7b5a 55%,#2f4a5f 100%)' : 'linear-gradient(135deg,#e8eee4 0%,#ffffff 45%,#f3d9a4 50%,#ffffff 55%,#cfe3f2 100%)' }} />
      {ke === 'satelit' ? 'Satelit' : 'Peta'}
    </button>
  );
}

/** Pesan bila gambar peta tidak bisa dimuat. Penanda toko tetap bisa dipakai. */
export function PesanPeta({ keadaan }: { keadaan: KeadaanPeta }) {
  if (keadaan !== 'ditolak') return null;
  return (
    <div role="status" className="pointer-events-auto flex flex-col gap-1 rounded-xl bg-warn-soft px-3 py-2.5 text-[12.5px] leading-snug text-warn-ink">
      <b>Gambar peta belum diizinkan{diAplikasi() ? ' di aplikasi Android' : ''}.</b>
      <span>{diAplikasi()
        ? 'Di akun MapTiler, tambahkan "localhost" pada Allowed HTTP origins kunci peta. Penanda toko tetap bisa dipakai.'
        : 'Kunci MapTiler menolak alamat ini. Penanda toko tetap bisa dipakai.'}</span>
    </div>
  );
}
