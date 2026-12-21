import Dexie, { type Table } from 'dexie';
import { DAY, nomorNota } from './format';
import { hitungKunjungan, type ItemHitung, type ModeBayar } from './hitung';
import { getSettings } from './settings';

export interface Toko {
  id?: number;
  nama: string;
  pemilik: string;
  hp: string;
  alamat: string;
  lat: number;
  lng: number;
  akurasi?: number;
  foto?: Blob;
  aktif: boolean;
  dibuat: number;
  siklusHari?: number; // kosong = ikut pengaturan
  piutang: number;
  jatuhTempo?: number;
  kunjunganTerakhir?: number;
  lakuTerakhir?: number;
  returTerakhir?: number;
  stokQty: number;
  stokNilai: number;
}

export interface Produk { id?: number; nama: string; harga: number; aktif: boolean }
export interface Stok { tokoId: number; produkId: number; qty: number }

export interface ItemKunjungan extends ItemHitung { laku: number; subtotal: number; titipBaru: number }

export interface Kunjungan {
  id?: number;
  tokoId: number;
  waktu: number;
  nomor: string;
  items: ItemKunjungan[];
  tagihan: number;
  piutangSebelum: number;
  mode: ModeBayar;
  metode: 'tunai' | 'transfer';
  dibayar: number;
  sisa: number;
  isiUlang: boolean;
  stokSesudahQty: number;
  stokSesudahNilai: number;
  titipanAwal?: boolean;
}

export interface Rekaman {
  id?: number;
  tokoId: number;
  kunjunganId?: number;
  waktu: number;
  durasiMs: number;
  mime: string;
  audio: Blob;
  status: 'baru' | 'proses' | 'selesai' | 'gagal';
  transkrip?: string;
  ringkasan?: string;
  galat?: string;
}

class IderDB extends Dexie {
  toko!: Table<Toko, number>;
  produk!: Table<Produk, number>;
  stok!: Table<Stok, [number, number]>;
  kunjungan!: Table<Kunjungan, number>;
  rekaman!: Table<Rekaman, number>;
  constructor() {
    super('ider');
    this.version(1).stores({
      toko: '++id, nama',
      produk: '++id, nama',
      stok: '[tokoId+produkId], tokoId',
      kunjungan: '++id, tokoId, waktu',
      rekaman: '++id, tokoId, kunjunganId, waktu',
    });
  }
}

export const db = new IderDB();

export const siklusToko = (t: Toko) => t.siklusHari ?? getSettings().siklus;

/** Tanggal kunjungan berikutnya; toko prospek tidak dijadwalkan. */
export function jadwalBerikut(t: Toko): number | undefined {
  if (!t.kunjunganTerakhir) return undefined;
  return t.kunjunganTerakhir + siklusToko(t) * DAY;
}

export async function tambahToko(d: Pick<Toko, 'nama' | 'pemilik' | 'hp' | 'alamat' | 'lat' | 'lng' | 'akurasi' | 'foto'>) {
  return db.toko.add({ ...d, aktif: true, dibuat: Date.now(), piutang: 0, stokQty: 0, stokNilai: 0 });
}

export interface InputSimpan {
  tokoId: number;
  items: ItemHitung[];
  isiUlang: boolean;
  mode: ModeBayar;
  sebagian: number;
  metode: 'tunai' | 'transfer';
}

/** Menyimpan kunjungan + memperbarui stok titipan dan piutang toko dalam satu transaksi. */
export async function simpanKunjungan(inp: InputSimpan): Promise<number> {
  return db.transaction('rw', db.toko, db.stok, db.kunjungan, async () => {
    const toko = await db.toko.get(inp.tokoId);
    if (!toko) throw new Error('Toko tidak ditemukan');
    const waktu = Date.now();
    const h = hitungKunjungan(inp.items, inp.isiUlang);
    const total = toko.piutang + h.tagihan;
    const dibayar = inp.mode === 'lunas' ? total : inp.mode === 'belum' ? 0 : Math.max(0, Math.min(inp.sebagian, total));
    const sisa = total - dibayar;
    const mulai = new Date(waktu).setHours(0, 0, 0, 0);
    const urut = (await db.kunjungan.where('waktu').aboveOrEqual(mulai).count()) + 1;

    const items: ItemKunjungan[] = inp.items.map((i) => {
      const over = i.ditemukan > i.lalu;
      const laku = over ? 0 : i.lalu - i.ditemukan;
      return { ...i, laku, subtotal: laku * i.harga, titipBaru: inp.isiUlang ? laku : 0 };
    });

    const kunj: Kunjungan = {
      tokoId: inp.tokoId, waktu, nomor: nomorNota(waktu, urut), items,
      tagihan: h.tagihan, piutangSebelum: toko.piutang, mode: inp.mode, metode: inp.metode,
      dibayar, sisa, isiUlang: inp.isiUlang,
      stokSesudahQty: h.stokSesudahQty, stokSesudahNilai: h.stokSesudahNilai,
    };
    const id = await db.kunjungan.add(kunj);

    for (const it of items) {
      await db.stok.put({ tokoId: inp.tokoId, produkId: it.produkId, qty: Math.max(0, it.ditemukan - it.rusak) + it.titipBaru });
    }
    await db.toko.update(inp.tokoId, {
      piutang: sisa,
      jatuhTempo: sisa > 0 ? waktu + (toko.siklusHari ?? getSettings().siklus) * DAY : undefined,
      kunjunganTerakhir: waktu,
      lakuTerakhir: h.totalLalu ? h.totalLaku / h.totalLalu : 1,
      returTerakhir: h.totalLalu ? h.totalRusak / h.totalLalu : 0,
      stokQty: h.stokSesudahQty,
      stokNilai: h.stokSesudahNilai,
    });
    return id;
  });
}

/** Titipan pertama ke toko (tanpa tagihan). */
export async function simpanTitipanAwal(tokoId: number, isi: { produkId: number; nama: string; harga: number; qty: number }[]): Promise<number> {
  return db.transaction('rw', db.toko, db.stok, db.kunjungan, async () => {
    const waktu = Date.now();
    const mulai = new Date(waktu).setHours(0, 0, 0, 0);
    const urut = (await db.kunjungan.where('waktu').aboveOrEqual(mulai).count()) + 1;
    const pakai = isi.filter((i) => i.qty > 0);
    const qty = pakai.reduce((a, i) => a + i.qty, 0);
    const nilai = pakai.reduce((a, i) => a + i.qty * i.harga, 0);
    const items: ItemKunjungan[] = pakai.map((i) => ({
      produkId: i.produkId, nama: i.nama, harga: i.harga, lalu: 0, ditemukan: 0, rusak: 0, laku: 0, subtotal: 0, titipBaru: i.qty,
    }));
    const id = await db.kunjungan.add({
      tokoId, waktu, nomor: nomorNota(waktu, urut), items, tagihan: 0, piutangSebelum: 0, mode: 'lunas', metode: 'tunai',
      dibayar: 0, sisa: 0, isiUlang: true, stokSesudahQty: qty, stokSesudahNilai: nilai, titipanAwal: true,
    });
    for (const i of pakai) await db.stok.put({ tokoId, produkId: i.produkId, qty: i.qty });
    await db.toko.update(tokoId, { kunjunganTerakhir: waktu, lakuTerakhir: 1, returTerakhir: 0, stokQty: qty, stokNilai: nilai, piutang: 0, jatuhTempo: undefined });
    return id;
  });
}

/** Data contoh untuk mencoba aplikasi. Semua toko di sekitar titik pusat. */
export async function isiDataContoh(pusat: { lat: number; lng: number }) {
  const now = Date.now();
  const produk = [
    { nama: 'Keripik Singkong 100 g', harga: 6000 },
    { nama: 'Kacang Bawang 150 g', harga: 8500 },
    { nama: 'Rengginang 200 g', harga: 10000 },
    { nama: 'Sambal Pecel 250 g', harga: 12000 },
  ];
  const pid: number[] = [];
  for (const p of produk) pid.push(await db.produk.add({ ...p, aktif: true }));
  const contoh = [
    { nama: 'Toko Berkah Jaya', pemilik: 'Bu Siti', hari: 14, telat: 0, piutang: 185000, dx: 0.004, dy: 0.002, laku: 0.7 },
    { nama: 'Warung Bu Darmi', pemilik: 'Bu Darmi', hari: 20, telat: 9, piutang: 420000, dx: -0.008, dy: 0.006, laku: 0.6 },
    { nama: 'Toko Sumber Rejeki', pemilik: 'Pak Hadi', hari: 15, telat: 0, piutang: 95000, dx: 0.011, dy: -0.004, laku: 0.2 },
    { nama: 'Toko Makmur', pemilik: 'Pak Joko', hari: 6, telat: 0, piutang: 0, dx: -0.013, dy: -0.002, laku: 0.8 },
    { nama: 'Toko Lestari', pemilik: 'Bu Ani', hari: 3, telat: 0, piutang: 0, dx: -0.002, dy: -0.009, laku: 0.9 },
    { nama: 'Warung Pak Kasno', pemilik: 'Pak Kasno', hari: 40, telat: 20, piutang: 310000, dx: 0.015, dy: 0.009, laku: 0.5 },
  ];
  for (const c of contoh) {
    const id = await db.toko.add({
      nama: c.nama, pemilik: c.pemilik, hp: '081234567890', alamat: '', lat: pusat.lat + c.dy, lng: pusat.lng + c.dx,
      aktif: true, dibuat: now - 60 * DAY, piutang: c.piutang,
      kunjunganTerakhir: now - c.hari * DAY,
      jatuhTempo: c.piutang > 0 ? (c.telat > 0 ? now - c.telat * DAY : now + 5 * DAY) : undefined,
      lakuTerakhir: c.laku, returTerakhir: 0, stokQty: 0, stokNilai: 0,
    });
    let qty = 0, nilai = 0;
    for (let k = 0; k < pid.length; k++) {
      const q = 6 + ((id + k) % 4) * 4;
      qty += q; nilai += q * produk[k].harga;
      await db.stok.put({ tokoId: id, produkId: pid[k], qty: q });
    }
    await db.toko.update(id, { stokQty: qty, stokNilai: nilai });
  }
  await db.toko.add({
    nama: 'Toko Barokah', pemilik: '', hp: '', alamat: '', lat: pusat.lat + 0.006, lng: pusat.lng + 0.012,
    aktif: true, dibuat: now - 2 * DAY, piutang: 0, stokQty: 0, stokNilai: 0,
  });
}

/* ---------- Cadangan ---------- */

const blobKeDataUrl = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });
const dataUrlKeBlob = async (u: string) => (await fetch(u)).blob();

/** Kosongkan semua tabel (toko, produk, stok, kunjungan, rekaman). Pengaturan di Akun tidak ikut terhapus. */
export async function hapusSemua() {
  await db.transaction('rw', [db.toko, db.produk, db.stok, db.kunjungan, db.rekaman], async () => {
    await Promise.all([db.toko.clear(), db.produk.clear(), db.stok.clear(), db.kunjungan.clear(), db.rekaman.clear()]);
  });
}

export async function ekspor(): Promise<string> {
  const toko = await Promise.all((await db.toko.toArray()).map(async (t) => ({ ...t, foto: t.foto ? await blobKeDataUrl(t.foto) : undefined })));
  const rekaman = await Promise.all((await db.rekaman.toArray()).map(async (r) => ({ ...r, audio: await blobKeDataUrl(r.audio) })));
  return JSON.stringify({
    app: 'ider', versi: 1, waktu: Date.now(),
    toko, rekaman, produk: await db.produk.toArray(), stok: await db.stok.toArray(), kunjungan: await db.kunjungan.toArray(),
  });
}

export async function impor(json: string) {
  const d = JSON.parse(json);
  if (d.app !== 'ider') throw new Error('Berkas ini bukan cadangan Ider');
  const toko: Toko[] = await Promise.all(
    (d.toko as (Omit<Toko, 'foto'> & { foto?: string })[]).map(async (t) => ({ ...t, foto: t.foto ? await dataUrlKeBlob(t.foto) : undefined })),
  );
  const rekaman: Rekaman[] = await Promise.all(
    (d.rekaman as (Omit<Rekaman, 'audio'> & { audio: string })[]).map(async (r) => ({ ...r, audio: await dataUrlKeBlob(r.audio) })),
  );
  await db.transaction('rw', [db.toko, db.produk, db.stok, db.kunjungan, db.rekaman], async () => {
    await Promise.all([db.toko.clear(), db.produk.clear(), db.stok.clear(), db.kunjungan.clear(), db.rekaman.clear()]);
    await db.toko.bulkAdd(toko);
    await db.produk.bulkAdd(d.produk);
    await db.stok.bulkAdd(d.stok);
    await db.kunjungan.bulkAdd(d.kunjungan);
    await db.rekaman.bulkAdd(rekaman);
  });
}
