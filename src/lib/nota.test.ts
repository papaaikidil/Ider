import { describe, expect, it } from 'vitest';
import { agendaNota, bayarNota, gabungJadwal, hariTerlewat, rencanaTerlaksana, hitungTagih, kelompokHari, notaDariDataLama, ringkasToko, sisaNota, statusNota, tanggalTagihNota, type Nota, aktivitasHariIni, statusKunjungan } from './nota';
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
    expect(telatHari(t, now)).toBe(3); // jatuh tempo 18 Des, dicek 21 Des: telat 3 hari kalender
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

describe('jadwal kunjungan dari tanggal tagih dan jatuh tempo', () => {
  it('tanggal tagih dipilih saat titip; nota lama tanpa tanggal = waktu titip + jarak kunjungan', () => {
    expect(tanggalTagihNota(titip({ tanggalTagih: akhirHari(now + 3 * DAY) }), 14)).toBe(akhirHari(now + 3 * DAY));
    expect(tanggalTagihNota(titip({ dibuat: now - 10 * DAY }), 14)).toBe(akhirHari(now + 4 * DAY));
  });
  it('agenda: titipan → tagih; sisa bayar → ambil bayaran; lunas → tidak ada', () => {
    const a = agendaNota(titip({ tanggalTagih: akhirHari(now + DAY) }), 14)!;
    expect([a.jenis, a.tanggal, a.nilai]).toEqual(['tagih', akhirHari(now + DAY), 20 * 6000 + 15 * 8500]);
    const d: Nota = { ...titip(), status: 'ditagih', ditagih: now, tagihan: 60_000, pembayaran: [{ waktu: now, jumlah: 20_000, metode: 'tunai' }], jatuhTempo: akhirHari(now + 2 * DAY) };
    expect(agendaNota(d, 14)).toEqual({ jenis: 'bayar', tanggal: akhirHari(now + 2 * DAY), nilai: 40_000 });
    expect(agendaNota({ ...d, ...bayarNota(d, 40_000, 'tunai', now) }, 14)).toBeNull();
  });
  it('jadwal toko = tanggal paling awal dari tagih titipan dan jatuh tempo bayar', () => {
    const d: Nota = { ...titip({ nomor: 'N0' }), status: 'ditagih', ditagih: now, tagihan: 60_000, pembayaran: [], jatuhTempo: akhirHari(now + 5 * DAY) };
    expect(ringkasToko([titip({ tanggalTagih: akhirHari(now + 2 * DAY) }), d], 14).jadwal).toBe(akhirHari(now + 2 * DAY));
    expect(ringkasToko([titip({ tanggalTagih: akhirHari(now + 9 * DAY) }), d], 14).jadwal).toBe(akhirHari(now + 5 * DAY));
    expect(ringkasToko([], 14).jadwal).toBeUndefined();
  });
  it('kelompok hari: terlewat & hari ini → Hari ini; lalu Besok, Lusa; selebihnya tidak tampil', () => {
    expect(kelompokHari(akhirHari(now - 3 * DAY), now)).toBe('hariIni');
    expect(kelompokHari(akhirHari(now), now)).toBe('hariIni');
    expect(kelompokHari(akhirHari(now + DAY), now)).toBe('besok');
    expect(kelompokHari(akhirHari(now + 2 * DAY), now)).toBe('lusa');
    expect(kelompokHari(akhirHari(now + 3 * DAY), now)).toBeNull();
    expect([hariTerlewat(akhirHari(now), now), hariTerlewat(akhirHari(now - DAY), now), hariTerlewat(akhirHari(now - 3 * DAY), now)]).toEqual([0, 1, 3]);
  });
  it('tanggal tagih tidak mengubah penilaian warna toko (hanya jadwal)', () => {
    const a = ringkasToko([titip({ tanggalTagih: akhirHari(now - 5 * DAY) })], 14);
    const b = ringkasToko([titip({ tanggalTagih: akhirHari(now + 5 * DAY) })], 14);
    expect(statusToko({ ...a, kunjunganTerakhir: a.kunjunganTerakhir }, now)).toBe(statusToko({ ...b }, now));
  });
});

describe('telat dihitung per hari kalender', () => {
  it('jatuh tempo Senin: Selasa pagi telat 1, Rabu malam telat 2; sama dengan "terlewat" di jadwal', () => {
    const senin = akhirHari(new Date(2026, 11, 21, 9).getTime());
    const selasaPagi = new Date(2026, 11, 22, 7).getTime(), rabuMalam = new Date(2026, 11, 23, 22).getTime();
    expect(telatHari({ piutang: 1, jatuhTempo: senin }, selasaPagi)).toBe(1);
    expect(telatHari({ piutang: 1, jatuhTempo: senin }, rabuMalam)).toBe(2);
    expect(hariTerlewat(senin, rabuMalam)).toBe(2);
    // batas "bermasalah" (> 14 hari) jatuh tepat di hari ke-15
    const hari15 = new Date(2026, 11, 21 + 15, 8).getTime(), hari14 = new Date(2026, 11, 21 + 14, 23).getTime();
    const dasar = { kunjunganTerakhir: senin - 10 * DAY, piutang: 5000, jatuhTempo: senin };
    expect([statusToko(dasar, hari14), statusToko(dasar, hari15)]).toEqual(['perhatian', 'bermasalah']);
  });
});

describe('rencana kunjungan manual', () => {
  it('jadwal toko = paling awal dari jadwal nota dan rencana; toko tanpa nota tetap terjadwal', () => {
    const r = { tanggal: akhirHari(now + DAY), catatan: 'Tawarkan titip barang' };
    expect(gabungJadwal(akhirHari(now + 5 * DAY), r)).toBe(akhirHari(now + DAY));
    expect(gabungJadwal(akhirHari(now - 2 * DAY), r)).toBe(akhirHari(now - 2 * DAY));
    expect(gabungJadwal(undefined, r)).toBe(akhirHari(now + DAY)); // toko prospek
    expect(gabungJadwal(akhirHari(now + 5 * DAY), undefined)).toBe(akhirHari(now + 5 * DAY));
  });
  it('rencana yang tanggalnya sudah tiba selesai saat titip/tagih; rencana hari lain tetap', () => {
    expect(rencanaTerlaksana({ tanggal: akhirHari(now) }, now)).toBe(true);
    expect(rencanaTerlaksana({ tanggal: akhirHari(now - 3 * DAY) }, now)).toBe(true);
    expect(rencanaTerlaksana({ tanggal: akhirHari(now + DAY) }, now)).toBe(false);
    expect(rencanaTerlaksana(undefined, now)).toBe(false);
  });
  it('rencana tidak mengubah penilaian: toko prospek tetap prospek', () => {
    expect(statusToko({ piutang: 0 }, now)).toBe('prospek');
  });
});

describe('tanda hari ini', () => {
  const now = new Date('2026-12-22T10:00:00+07:00').getTime(), kemarin = now - 86_400_000;
  const items = [{ produkId: 1, nama: 'A', harga: 10000, titip: 5 }];
  const dasar = { nomor: 'x', items, tagihan: 0, pembayaran: [] };
  it('menolak dititipin hanya berlaku hari itu dan kalah oleh transaksi nota', () => {
    const toko = [{ id: 1, menolak: { waktu: now } }, { id: 2, menolak: { waktu: now } }, { id: 3, menolak: { waktu: kemarin } }];
    const h = aktivitasHariIni([{ ...dasar, tokoId: 2, dibuat: now, status: 'titip' }], now, toko);
    expect(statusKunjungan(h.get(1)!)).toBe('menolak');
    expect(statusKunjungan(h.get(2)!)).toBe('belumBayar');
    expect(h.has(3)).toBe(false);
  });
  it('menentukan label: belum bayar, cicil, lunas, belum dikunjungi', () => {
    const h = aktivitasHariIni([
      { ...dasar, tokoId: 1, dibuat: kemarin, status: 'ditagih', ditagih: now, tagihan: 20000, pembayaran: [{ waktu: now, jumlah: 15000, metode: 'tunai' }] },
      { ...dasar, tokoId: 1, dibuat: now, status: 'titip' },
      { ...dasar, tokoId: 2, dibuat: now, status: 'titip' },
      { ...dasar, tokoId: 3, dibuat: kemarin, status: 'titip' },
      { ...dasar, tokoId: 4, dibuat: kemarin, status: 'ditagih', ditagih: kemarin, tagihan: 9000, pembayaran: [{ waktu: now, jumlah: 9000, metode: 'tunai' }] },
    ], now);
    expect(h.get(1)).toEqual({ uang: 15000, tagihan: 20000, titip: 50000, sisa: 5000 });
    expect(statusKunjungan(h.get(1)!)).toBe('cicil');
    expect(statusKunjungan(h.get(2)!)).toBe('belumBayar');
    expect(h.has(3)).toBe(false);
    expect(statusKunjungan(h.get(4)!)).toBe('lunas');
  });
});
