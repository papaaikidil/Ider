import { describe, expect, it } from 'vitest';
import { awalPeriode, geserPeriode, kejadianOmset, labelPeriode, rincianToko, ringkasPeriode, totalOmset } from './omset';
import type { Nota } from './nota';

const t = (y: number, m: number, d: number, h = 10) => new Date(y, m - 1, d, h).getTime();
const now = t(2026, 12, 22, 9); // Selasa
const items = [{ produkId: 1, nama: 'Keripik', harga: 6000, titip: 20, sisa: 5 }];
const ditagih = (p: Partial<Nota>): Nota => ({ tokoId: 1, nomor: 'N', dibuat: t(2026, 12, 1), items, status: 'ditagih', ditagih: now, tagihan: 90_000, pembayaran: [], ...p });

describe('omset: penjualan dan uang masuk', () => {
  it('penjualan dicatat di hari penagihan, uang masuk di hari pembayaran (cicilan terpisah)', () => {
    const k = kejadianOmset([
      ditagih({ pembayaran: [{ waktu: now, jumlah: 40_000, metode: 'tunai' }, { waktu: t(2026, 12, 28), jumlah: 50_000, metode: 'transfer' }] }),
      { ...ditagih({ tokoId: 2 }), status: 'titip', ditagih: undefined }, // belum ditagih: bukan omset
      ditagih({ tokoId: 3, saldoAwal: true, tagihan: 70_000, pembayaran: [{ waktu: now, jumlah: 20_000, metode: 'tunai' }] }), // piutang lama: hanya uang masuknya
    ]);
    const [hariIni] = ringkasPeriode(k, 'hari', 1, now);
    expect([hariIni.jual, hariIni.masuk, hariIni.toko, hariIni.tagih]).toEqual([90_000, 60_000, 2, 1]);
    const [mingguDepan] = ringkasPeriode(k, 'hari', 1, t(2026, 12, 28));
    expect([mingguDepan.jual, mingguDepan.masuk]).toEqual([0, 50_000]);
  });
  it('catatan versi lama ikut dihitung', () => {
    const k = kejadianOmset([], { kunjungan: [{ waktu: t(2026, 11, 5), tagihan: 36_000, dibayar: 20_000, tokoId: 2 }], bayar: [{ waktu: t(2026, 11, 9), jumlah: 5_000, tokoId: 2 }] });
    const [, nov] = ringkasPeriode(k, 'bulan', 2, now);
    expect([nov.jual, nov.masuk]).toEqual([36_000, 25_000]);
  });
});

describe('omset: batas periode (waktu lokal)', () => {
  it('minggu dimulai Senin; bulan tanggal 1; tahun 1 Januari', () => {
    expect(awalPeriode(now, 'minggu')).toBe(t(2026, 12, 21, 0));
    expect(awalPeriode(t(2026, 12, 27, 23), 'minggu')).toBe(t(2026, 12, 21, 0)); // Minggu masih minggu yang sama
    expect(awalPeriode(t(2026, 12, 28, 0), 'minggu')).toBe(t(2026, 12, 28, 0));
    expect(awalPeriode(now, 'bulan')).toBe(t(2026, 12, 1, 0));
    expect(awalPeriode(now, 'tahun')).toBe(t(2026, 1, 1, 0));
    expect(geserPeriode(t(2026, 1, 1, 0), 'bulan', -1)).toBe(t(2025, 12, 1, 0));
    expect(geserPeriode(t(2026, 3, 1, 0), 'bulan', -1)).toBe(t(2026, 2, 1, 0));
  });
  it('kejadian pukul 23.59 dan 00.00 masuk hari yang benar', () => {
    const k = kejadianOmset([ditagih({ ditagih: new Date(2026, 11, 21, 23, 59).getTime() }), ditagih({ ditagih: new Date(2026, 11, 22, 0, 0).getTime(), tagihan: 10_000 })]);
    const [hariIni, kemarin] = ringkasPeriode(k, 'hari', 2, now);
    expect([hariIni.jual, kemarin.jual]).toEqual([10_000, 90_000]);
    const [mingguIni] = ringkasPeriode(k, 'minggu', 1, now);
    expect(mingguIni.jual).toBe(100_000);
  });
  it('rincian per toko dan nama periode', () => {
    const k = kejadianOmset([ditagih({}), ditagih({ tokoId: 2, tagihan: 150_000, pembayaran: [{ waktu: now, jumlah: 150_000, metode: 'tunai' }] })]);
    expect(rincianToko(k, awalPeriode(now, 'hari'), awalPeriode(now, 'hari') + 86_400_000)).toEqual([{ tokoId: 2, jual: 150_000, masuk: 150_000 }, { tokoId: 1, jual: 90_000, masuk: 0 }]);
    expect([labelPeriode(awalPeriode(now, 'hari'), 'hari'), labelPeriode(awalPeriode(now, 'minggu'), 'minggu'), labelPeriode(awalPeriode(now, 'bulan'), 'bulan'), labelPeriode(awalPeriode(t(2026, 12, 30), 'minggu'), 'minggu')])
      .toEqual(['Sel, 22 Des', '21–27 Des', 'Desember 2026', '28 Des – 3 Jan']);
  });
});

describe('total omset di Profil', () => {
  it('keseluruhan = sudah tertagih + belum tertagih; titipan belum ditagih dipisah', () => {
    const r = totalOmset([
      ditagih({ pembayaran: [{ waktu: now, jumlah: 40_000, metode: 'tunai' }] }),
      { ...ditagih({ tokoId: 2 }), status: 'titip', ditagih: undefined, tagihan: 0 },
    ]);
    expect(r).toEqual({ keseluruhan: 90_000, diterima: 40_000, belum: 50_000, titipan: 120_000 });
  });
});
