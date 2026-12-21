import { describe, expect, it } from 'vitest';
import { hitungBayar, hitungKunjungan, type ItemHitung } from './hitung';
import { statusToko, telatHari } from './status';
import { DAY, nomorNota, nomorWa, rp } from './format';

// Angka dari desain layar Kunjungan / Bayar / Nota
const items: ItemHitung[] = [
  { produkId: 1, nama: 'Keripik Singkong 100 g', harga: 6000, lalu: 20, ditemukan: 8, rusak: 0 },
  { produkId: 2, nama: 'Kacang Bawang 150 g', harga: 8500, lalu: 15, ditemukan: 6, rusak: 1 },
  { produkId: 3, nama: 'Rengginang 200 g', harga: 10000, lalu: 10, ditemukan: 7, rusak: 0 },
  { produkId: 4, nama: 'Sambal Pecel 250 g', harga: 12000, lalu: 12, ditemukan: 12, rusak: 0 },
];

describe('hitung kunjungan', () => {
  it('tagihan = laku × harga, retur tidak ditagih', () => {
    const h = hitungKunjungan(items, true);
    expect(h.tagihan).toBe(178_500);
    expect(h.totalLaku).toBe(24);
    expect(h.totalRusak).toBe(1);
  });
  it('stok sesudah dengan dan tanpa isi ulang', () => {
    const a = hitungKunjungan(items, true);
    expect([a.stokSesudahQty, a.stokSesudahNilai]).toEqual([56, 483_000]);
    const b = hitungKunjungan(items, false);
    expect([b.stokSesudahQty, b.stokSesudahNilai]).toEqual([32, 304_500]);
  });
  it('titip ulang diatur sendiri, termasuk produk baru', () => {
    const atur: ItemHitung[] = [
      { ...items[0], titip: 0 }, // produk diganti: tidak diisi lagi
      { ...items[1], titip: 9 },
      { ...items[2], titip: 3 },
      { ...items[3], titip: 0 },
      { produkId: 5, nama: 'Produk baru', harga: 5000, lalu: 0, ditemukan: 0, rusak: 0, titip: 10 },
    ];
    const h = hitungKunjungan(atur, false);
    expect(h.tagihan).toBe(178_500); // produk baru tidak menambah tagihan
    expect(h.titipBaruQty).toBe(22);
    expect(h.titipBaruNilai).toBe(9 * 8500 + 3 * 10000 + 10 * 5000);
    expect(h.stokSesudahQty).toBe(32 + 22);
    // mode otomatis mengabaikan angka titip
    expect(hitungKunjungan(atur, true).titipBaruQty).toBe(24);
  });
  it('ditemukan lebih dari titipan ditandai', () => {
    const h = hitungKunjungan([{ ...items[0], ditemukan: 25 }], true);
    expect(h.adaLebih).toBe(true);
    expect(h.tagihan).toBe(0);
  });
});

describe('bayar', () => {
  const total = 363_500;
  it('lunas / belum / sebagian', () => {
    expect(hitungBayar(total, 'lunas', 0)).toEqual({ dibayar: total, sisa: 0 });
    expect(hitungBayar(total, 'belum', 0)).toEqual({ dibayar: 0, sisa: total });
    expect(hitungBayar(total, 'sebagian', 200_000)).toEqual({ dibayar: 200_000, sisa: 163_500 });
    expect(hitungBayar(total, 'sebagian', 999_999).sisa).toBe(0);
  });
});

describe('status toko', () => {
  const now = Date.UTC(2026, 11, 21);
  it('prospek bila belum pernah dikunjungi', () => {
    expect(statusToko({ piutang: 0 }, now)).toBe('prospek');
  });
  it('lancar, perhatian, bermasalah', () => {
    const dasar = { kunjunganTerakhir: now - 14 * DAY, piutang: 0, lakuTerakhir: 0.8, returTerakhir: 0 };
    expect(statusToko(dasar, now)).toBe('lancar');
    expect(statusToko({ ...dasar, lakuTerakhir: 0.2 }, now)).toBe('perhatian');
    expect(statusToko({ ...dasar, piutang: 1000, jatuhTempo: now - 9 * DAY }, now)).toBe('perhatian');
    expect(telatHari({ piutang: 1000, jatuhTempo: now - 9 * DAY }, now)).toBe(9);
    expect(statusToko({ ...dasar, piutang: 1000, jatuhTempo: now - 15 * DAY }, now)).toBe('bermasalah');
    expect(statusToko({ ...dasar, returTerakhir: 0.3 }, now)).toBe('bermasalah');
  });
});

describe('format', () => {
  it('rupiah, nota, whatsapp', () => {
    expect(rp(363500)).toBe('Rp 363.500');
    expect(nomorNota(new Date(2026, 11, 21).getTime(), 1)).toBe('IDR-20261221-001');
    expect(nomorWa('0812-3456-789')).toBe('628123456789');
    expect(nomorWa('+62 812 3456 789')).toBe('628123456789');
  });
});
