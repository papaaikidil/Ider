import { useState } from 'react';
import { createPortal } from 'react-dom';
import { aturLabel, type Toko } from '../lib/db';
import { segarkanTokenDrive } from '../lib/drive';
import { labelHariIni, type StatusKunjungan } from '../lib/nota';
import { Lapisan } from './ui';

/** Lima label kunjungan, masing-masing satu warna (permintaan pemilik). */
export const LABEL: Record<StatusKunjungan | 'belum', { teks: string; warna: string; tinta: string }> = {
  belum: { teks: 'Belum dikunjungi', warna: '#F59E0B', tinta: '#451A03' },
  belumBayar: { teks: 'Sudah dikunjungi, belum bayar', warna: '#DC2626', tinta: '#fff' },
  cicil: { teks: 'Sudah dikunjungi, cicil bayar', warna: '#2563EB', tinta: '#fff' },
  lunas: { teks: 'Sudah dikunjungi, bayar lunas', warna: '#15803D', tinta: '#fff' },
  menolak: { teks: 'Sudah dikunjungi, menolak dititipin', warna: '#7C3AED', tinta: '#fff' },
};

/** Latar dan garis tepi baris daftar, sewarna dengan label yang dipilih. */
export const gayaLabel = (t: Toko) => {
  const l = labelHariIni(t);
  if (!l) return undefined;
  return { background: `color-mix(in srgb, ${LABEL[l].warna} 13%, transparent)`, boxShadow: `inset 5px 0 0 ${LABEL[l].warna}` };
};

/** Label yang bisa diketuk untuk diubah. Harus di luar tombol baris (tombol tidak boleh di dalam tombol). */
export function LabelKunjungan({ toko, className = '' }: { toko: Toko; className?: string }) {
  const [buka, setBuka] = useState(false);
  const kini = labelHariIni(toko) ?? 'belum';
  const pilih = (s: StatusKunjungan | 'belum') => { segarkanTokenDrive(); void aturLabel(toko.id!, s === 'belum' ? undefined : s); setBuka(false); };
  const l = LABEL[kini];
  return (
    <>
      <div className={className}>
        <button type="button" onClick={() => setBuka(true)} aria-label={`Ubah label ${toko.nama}: ${l.teks}`}
          className="inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-lg border-0 px-2.5 py-1 text-left text-[12px] font-extrabold leading-snug" style={{ background: l.warna, color: l.tinta }}>
          <span>{l.teks}</span><span aria-hidden="true">▾</span>
        </button>
      </div>
      {buka && createPortal( // di luar lembar peta, supaya tidak tertimpa tulisan hak cipta peta
        <div className="fixed inset-0 z-[2000]">
        <Lapisan tutup={() => setBuka(false)}>
          <section role="dialog" aria-label="Pilih label kunjungan" className="pb-safe relative flex max-h-[90%] flex-col gap-2.5 overflow-y-auto rounded-t-3xl bg-card px-5 pb-5 pt-5">
            <div className="flex flex-col gap-0.5">
              <h2 className="text-[19px] font-extrabold">Label kunjungan</h2>
              <p className="text-[13px] text-sub">{toko.nama} · berlaku untuk hari ini.</p>
            </div>
            {(Object.keys(LABEL) as (StatusKunjungan | 'belum')[]).map((k) => (
              <button key={k} type="button" aria-pressed={k === kini} onClick={() => pilih(k)}
                className={`flex min-h-12 items-center gap-3 rounded-xl bg-card px-3.5 text-left text-[14.5px] font-bold text-ink ${k === kini ? 'border-2 border-accent' : 'border border-edge'}`}>
                <span aria-hidden="true" className="size-4 flex-none rounded-full" style={{ background: LABEL[k].warna }} />
                <span className="flex-1">{LABEL[k].teks}</span>
                {k === kini && <span aria-hidden="true">✓</span>}
              </button>
            ))}
          </section>
        </Lapisan>
        </div>,
        document.body,
      )}
    </>
  );
}
