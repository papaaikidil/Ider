import { describe, expect, it } from 'vitest';
import { bayarNota, hitungTagih, notaDariDataLama, ringkasToko, sisaNota, statusNota, type Nota } from './nota';
import { statusToko, telatHari } from './status';
import { akhirHari, DAY } from './format';

const now = new Date(2026, 11, 21, 10).getTime();
const items = [
  { produkId: 1, nama: 'Keripik', harga: 6000, titip: 20 },
  { produkId: 2, nama: 'Kacang', harga: 8500, titip: 15 },
];
const titip = (p: Partial<Nota> = {}): Nota => ({ tokoId: 1, nomor: 'N1', dibuat: now - 10 * DAY, items, status: 'titip', tagihan: 0, pembayaran: [], ...p });

describe('nota: titip lalu tagih', () => {
  it('laku = titip − sisa di rak; rusak tidak ditagih; sisa lebih ditandai', () => {
    const h = hitungTagih([{ ...items[0], sisa: 8 }, { ...items[1], sisa: 6, rusak: 1 }]);
    expect(h.tagihan).toBe(12 * 6000 + 9 * 8500);
    expect([h.totalLaku, h.totalRusak, h.sisaBaikQty]).toEqual([21, 1, 13]);
    expect(hitungTagih([{ ...items[0], sisa: 25 }]).adaLebih).toBe(true);
    expect(hitungTagih([{ ...items[0] }]).tagihan).toBe(0); // belum diisi = semua masih ada
  });
  it('status: belum ditagih → belum dibayar → dicicil → lunas', () => {
    const n = titip();
    expect(statusNota(n)).toBe('titip');
    const d = { ...n, status: 'ditagih' as const, ditagih: now, tagihan: 150_000, jatuhTempo: akhirHari(now + 7 * DAY) };
    expect(statusNota(d)).toBe('belum');
    const c = { ...d, ...bayarNota(d, 50_000, 'tunai', now) };
    expect([statusNota(c), sisaNota(c), c.jatuhTempo]).toEqual(['dicicil', 100_000, d.jatuhTempo]);
    const l = { ...c, ...bayarNota(c, 999_999, 'transfer', now) };
    expect([statusNota(l), sisaNota(l), l.jatuhTempo]).toEqual(['lunas', 0, undefined]);
    expect(l.pembayaran.map((p) => p.jumlah)).toEqual([50_000, 100_000]); // kelebihan bayar dipotong ke sisa
    expect(statusNota({ ...d, tagihan: 0 })).toBe('tanpa');
  });
});

describe('ringkasan toko dari nota (dasar penilaian)', () => {
  it('barang di toko dari nota belum ditagih; piutang dari nota yang sudah ditagih', () => {
    const r = ringkasToko([
      titip(),
      { ...titip({ nomor: 'N0', dibuat: now - 20 * DAY }), status: 'ditagih', ditagih: now - 5 * DAY, tagihan: 90_000, pembayaran: [{ waktu: now, jumlah: 30_000, metode: 'tunai' }], jatuhTempo: akhirHari(now + 3 * DAY),
        items: [{ ...items[0], sisa: 5 }, { ...items[1], sisa: 15 }] },
    ]);
    expect([r.stokQty, r.stokNilai]).toEqual([35, 20 * 6000 + 15 * 8500]);
    expect(r.piutang).toBe(60_000);
    expect(r.jatuhTempo).toBe(akhirHari(now + 3 * DAY));
    expect(r.lakuTerakhir).toBeCloseTo(15 / 35);
    expect(r.kunjunganTerakhir).toBe(now - 5 * DAY);
  });
  it('jatuh tempo = yang paling awal di antara nota bersisa; nota lunas tidak dihitung', () => {
    const tagih = (tempo: number, bayar = 0): Nota => ({ ...titip(), status: 'ditagih', ditagih: now - 20 * DAY, tagihan: 50_000, pembayaran: bayar ? [{ waktu: now, jumlah: bayar, metode: 'tunai' }] : [], jatuhTempo: tempo });
    const r = ringkasToko([tagih(akhirHari(now - 16 * DAY), 50_000), tagih(akhirHari(now - 3 * DAY)), tagih(akhirHari(now + 5 * DAY))]);
    expect(r.piutang).toBe(100_000);
    expect(r.jatuhTempo).toBe(akhirHari(now - 3 * DAY));
    const t = { ...r, kunjunganTerakhir: now - DAY };
    expect(telatHari(t, now)).toBe(2);
    expect(statusToko(t, now)).toBe('perhatian');
  });
  it('toko baru (hanya titip) lancar; toko tanpa nota prospek; retur tinggi bermasalah', () => {
    expect(statusToko({ ...ringkasToko([titip()]) }, now)).toBe('lancar');
    expect(statusToko({ ...ringkasToko([]) }, now)).toBe('prospek');
    const retur: Nota = { ...titip(), status: 'ditagih', ditagih: now, tagihan: 0, items: [{ ...items[0], sisa: 20, rusak: 12 }, { ...items[1], sisa: 15 }] };
    expect(statusToko(ringkasToko([retur]), now)).toBe('bermasalah'); // retur 12/35 = 34%
  });
});

describe('pemindahan data lama', () => {
  it('stok jadi nota belum ditagih, piutang jadi nota piutang lama dengan jatuh tempo yang sama', () => {
    const n = notaDariDataLama(
      [{ id: 7, piutang: 310_000, jatuhTempo: now - 20 * DAY, kunjunganTerakhir: now - 40 * DAY, dibuat: now - 60 * DAY }, { id: 8, piutang: 0, dibuat: now }],
      [{ tokoId: 7, produkId: 1, qty: 14 }, { tokoId: 7, produkId: 2, qty: 0 }],
      [{ id: 1, nama: 'Keripik', harga: 6000 }, { id: 2, nama: 'Kacang', harga: 8500 }],
      () => 'X',
    );
    expect(n).toHaveLength(2);
    expect(n[0]).toMatchObject({ tokoId: 7, status: 'titip', items: [{ produkId: 1, titip: 14 }] });
    expect(n[1]).toMatchObject({ tokoId: 7, status: 'ditagih', tagihan: 310_000, saldoAwal: true });
    const r = ringkasToko(n);
    expect([r.piutang, r.stokQty, r.kunjunganTerakhir]).toEqual([310_000, 14, now - 40 * DAY]);
    expect(telatHari(r, now)).toBe(20); // penilaian sama dengan sebelum dipindah
  });
});
