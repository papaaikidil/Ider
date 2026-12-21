import { describe, expect, it } from 'vitest';
import { hitungBayar, hitungKunjungan, statusNota, terapkanBayar, type ItemHitung } from './hitung';
import { statusToko, telatHari } from './status';
import { akhirHari, DAY, nomorNota, nomorWa, rp } from './format';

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

describe('status nota', () => {
  const k = { sisa: 300_000, dibayar: 63_500, tagihan: 178_500, piutangSebelum: 185_000 };
  it('dicicil, lalu lunas setelah cicilan', () => {
    expect(statusNota(k, 0, true)).toEqual({ status: 'dicicil', sisaKini: 300_000 });
    expect(statusNota(k, 100_000, true)).toEqual({ status: 'dicicil', sisaKini: 200_000 });
    expect(statusNota(k, 300_000, true).status).toBe('lunas');
    expect(statusNota(k, 999_999, true).sisaKini).toBe(0);
  });
  it('belum dibayar sama sekali', () => {
    expect(statusNota({ ...k, dibayar: 0, sisa: 363_500 }, 0, true).status).toBe('belum');
  });
  it('nota lama: sisa dibawa ke nota berikutnya, bukan "belum dibayar"', () => {
    expect(statusNota({ ...k, dibayar: 0 }, 0, false).status).toBe('diteruskan');
    expect(statusNota({ ...k, sisa: 0, dibayar: 363_500 }, 0, false).status).toBe('lunas');
  });
  it('titipan pertama / tanpa tagihan', () => {
    expect(statusNota({ sisa: 0, dibayar: 0, tagihan: 0, piutangSebelum: 0 }, 0, true).status).toBe('tanpa');
  });
});

describe('pembayaran susulan dan penilaian toko', () => {
  const now = new Date(2026, 11, 21, 10).getTime();
  const dasar = { kunjunganTerakhir: now - 3 * DAY, lakuTerakhir: 0.7, returTerakhir: 0 };
  it('cicilan mengurangi piutang tapi jatuh tempo tetap; lunas menghapus jatuh tempo', () => {
    const jt = now - 5 * DAY;
    expect(terapkanBayar(300_000, jt, 100_000)).toEqual({ jumlah: 100_000, piutang: 200_000, jatuhTempo: jt });
    const lunas = terapkanBayar(200_000, jt, 250_000);
    expect(lunas).toEqual({ jumlah: 200_000, piutang: 0, jatuhTempo: undefined });
    // toko yang tadinya telat 5 hari jadi lancar setelah lunas
    expect(statusToko({ ...dasar, piutang: 200_000, jatuhTempo: jt }, now)).toBe('perhatian');
    expect(statusToko({ ...dasar, piutang: lunas.piutang, jatuhTempo: lunas.jatuhTempo }, now)).toBe('lancar');
  });
  it('jatuh tempo pilihan sendiri dihitung sampai akhir hari itu', () => {
    const hariIni = akhirHari(now);
    expect(telatHari({ piutang: 1000, jatuhTempo: hariIni }, now)).toBe(0); // jatuh tempo hari ini: belum telat
    expect(telatHari({ piutang: 1000, jatuhTempo: hariIni }, now + DAY)).toBe(1); // besoknya telat 1 hari
    expect(statusToko({ ...dasar, piutang: 1000, jatuhTempo: akhirHari(now + 10 * DAY) }, now)).toBe('lancar'); // tempo diundur: tidak telat
  });
});
