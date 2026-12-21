import Dexie, { type Table } from 'dexie';
import { akhirHari, DAY, nomorNota } from './format';
import { hitungKunjungan, terapkanBayar, titipBaru, type ItemHitung, type ModeBayar } from './hitung';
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
  jatuhTempo?: number; // batas bayar sisa piutang (akhir hari), bila ada sisa
  catatanNota?: string; // catatan yang ikut tercetak di nota
}

/** Pembayaran susulan (cicilan) setelah nota dibuat. Selalu dicatat pada nota terbaru toko. */
export interface Bayar {
  id?: number;
  tokoId: number;
  kunjunganId: number;
  waktu: number;
  jumlah: number;
  metode: 'tunai' | 'transfer';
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

/** Catatan sales tentang toko: diketik atau didiktekan. kunjunganId terisi bila dibuat saat kunjungan. */
export interface Catatan {
  id?: number;
  tokoId: number;
  kunjunganId?: number;
  waktu: number;
  teks: string;
}

class IderDB extends Dexie {
  toko!: Table<Toko, number>;
  produk!: Table<Produk, number>;
  stok!: Table<Stok, [number, number]>;
  kunjungan!: Table<Kunjungan, number>;
  rekaman!: Table<Rekaman, number>;
  catatan!: Table<Catatan, number>;
  bayar!: Table<Bayar, number>;
  constructor() {
    super('ider');
    this.version(1).stores({
      toko: '++id, nama',
      produk: '++id, nama',
      stok: '[tokoId+produkId], tokoId',
      kunjungan: '++id, tokoId, waktu',
      rekaman: '++id, tokoId, kunjunganId, waktu',
    });
    this.version(2).stores({ catatan: '++id, tokoId, kunjunganId, waktu' });
    this.version(3).stores({ bayar: '++id, tokoId, kunjunganId, waktu' });
  }
}

export const db = new IderDB();

/*
 * Pembaruan versi database. Kalau Ider versi lama masih terbuka di tab lain (sering dibekukan Android
 * di latar belakang), tab lama itu menahan database dan versi baru menunggu terus. Tab lama kami
 * minta menutup koneksi dan memuat ulang; kalau tetap tertahan, layar memberi tahu pengguna.
 */
type StatusDb = 'buka' | 'tertahan' | 'galat';
let statusDb: StatusDb = 'buka';
let galatDb = '';
const subsDb = new Set<() => void>();
const setStatusDb = (s: StatusDb, g = '') => { statusDb = s; galatDb = g; subsDb.forEach((f) => f()); };
export const pantauDb = (f: () => void) => { subsDb.add(f); return () => subsDb.delete(f); };
export const bacaStatusDb = () => statusDb;
export const bacaGalatDb = () => galatDb;
db.on('blocked', () => setStatusDb('tertahan'));
db.on('versionchange', () => {
  db.close();
  setTimeout(() => location.reload(), 200);
  return false;
});
db.open().then(() => { if (statusDb !== 'buka') setStatusDb('buka'); }, (e: unknown) => setStatusDb('galat', e instanceof Error ? e.message : String(e)));

/* Penanda data berubah, dipakai cadangan otomatis. Dexie hook berjalan di dalam transaksi, jadi cukup pasang penanda. */
const pendengarUbah = new Set<() => void>();
export const saatDataBerubah = (f: () => void) => { pendengarUbah.add(f); return () => pendengarUbah.delete(f); };
let sedangImpor = false; // data hasil pulihkan tidak perlu langsung dicadangkan ulang
export function tandaiBerubah(): void { setTimeout(() => { if (!sedangImpor) pendengarUbah.forEach((f) => f()); }, 0); }
// Penting: hook 'creating' memakai nilai kembalian sebagai kunci baru, jadi fungsi ini harus mengembalikan undefined.
for (const tb of [db.toko, db.produk, db.stok, db.kunjungan, db.rekaman, db.catatan, db.bayar] as unknown as Table<unknown, unknown>[]) {
  tb.hook('creating', () => { tandaiBerubah(); });
  tb.hook('updating', () => { tandaiBerubah(); });
  tb.hook('deleting', () => { tandaiBerubah(); });
}

/** Simpan catatan bila teksnya tidak kosong. */
export async function tambahCatatan(tokoId: number, teks: string, kunjunganId?: number) {
  const t = teks.trim();
  if (!t) return;
  return db.catatan.add({ tokoId, teks: t, waktu: Date.now(), kunjunganId });
}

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
  catatan?: string; // catatan pribadi, tidak ikut nota
  catatanNota?: string;
  jatuhTempo?: number; // bila kosong: jadwal kunjungan berikutnya
}

/** Menyimpan kunjungan + memperbarui stok titipan dan piutang toko dalam satu transaksi. */
export async function simpanKunjungan(inp: InputSimpan): Promise<number> {
  return db.transaction('rw', [db.toko, db.stok, db.kunjungan, db.catatan], async () => {
    const toko = await db.toko.get(inp.tokoId);
    if (!toko) throw new Error('Toko tidak ditemukan');
    const waktu = Date.now();
    const h = hitungKunjungan(inp.items, inp.isiUlang);
    const total = toko.piutang + h.tagihan;
    const dibayar = inp.mode === 'lunas' ? total : inp.mode === 'belum' ? 0 : Math.max(0, Math.min(inp.sebagian, total));
    const sisa = total - dibayar;
    const mulai = new Date(waktu).setHours(0, 0, 0, 0);
    const urut = (await db.kunjungan.where('waktu').aboveOrEqual(mulai).count()) + 1;

    const items: ItemKunjungan[] = inp.items
      .map((i) => {
        const over = i.ditemukan > i.lalu;
        const laku = over ? 0 : i.lalu - i.ditemukan;
        const { titip: _t, ...rest } = i;
        return { ...rest, laku, subtotal: laku * i.harga, titipBaru: titipBaru(i, inp.isiUlang) };
      })
      .filter((i) => i.lalu > 0 || i.titipBaru > 0); // produk baru yang tidak jadi dititip tidak dicatat

    const kunj: Kunjungan = {
      tokoId: inp.tokoId, waktu, nomor: nomorNota(waktu, urut), items,
      tagihan: h.tagihan, piutangSebelum: toko.piutang, mode: inp.mode, metode: inp.metode,
      dibayar, sisa, isiUlang: inp.isiUlang,
      stokSesudahQty: h.stokSesudahQty, stokSesudahNilai: h.stokSesudahNilai,
      jatuhTempo: sisa > 0 ? (inp.jatuhTempo ?? akhirHari(waktu + (toko.siklusHari ?? getSettings().siklus) * DAY)) : undefined,
      catatanNota: inp.catatanNota?.trim() || undefined,
    };
    const id = await db.kunjungan.add(kunj);
    if (inp.catatan?.trim()) await db.catatan.add({ tokoId: inp.tokoId, kunjunganId: id, waktu, teks: inp.catatan.trim() });

    for (const it of items) {
      await db.stok.put({ tokoId: inp.tokoId, produkId: it.produkId, qty: Math.max(0, it.ditemukan - it.rusak) + it.titipBaru });
    }
    await db.toko.update(inp.tokoId, {
      piutang: sisa,
      jatuhTempo: kunj.jatuhTempo,
      kunjunganTerakhir: waktu,
      lakuTerakhir: h.totalLalu ? h.totalLaku / h.totalLalu : 1,
      returTerakhir: h.totalLalu ? h.totalRusak / h.totalLalu : 0,
      stokQty: h.stokSesudahQty,
      stokNilai: h.stokSesudahNilai,
    });
    return id;
  });
}

/** Kunjungan terakhir sebuah toko (pembawa saldo piutang saat ini). */
export async function notaTerbaru(tokoId: number): Promise<Kunjungan | undefined> {
  const semua = await db.kunjungan.where('tokoId').equals(tokoId).toArray();
  return semua.sort((a, b) => b.waktu - a.waktu || (b.id ?? 0) - (a.id ?? 0))[0];
}

/** Catat pembayaran susulan pada nota terbaru. Mengembalikan jumlah yang benar-benar dicatat. */
export async function catatBayar(kunjunganId: number, jumlah: number, metode: 'tunai' | 'transfer'): Promise<number> {
  return db.transaction('rw', [db.toko, db.kunjungan, db.bayar], async () => {
    const k = await db.kunjungan.get(kunjunganId);
    if (!k) throw new Error('Nota tidak ditemukan');
    const toko = await db.toko.get(k.tokoId);
    if (!toko) throw new Error('Toko tidak ditemukan');
    if ((await notaTerbaru(k.tokoId))?.id !== k.id) throw new Error('Pembayaran hanya bisa dicatat di nota terbaru toko ini');
    const h = terapkanBayar(toko.piutang, toko.jatuhTempo, jumlah);
    if (h.jumlah <= 0) throw new Error('Tidak ada sisa piutang');
    await db.bayar.add({ tokoId: k.tokoId, kunjunganId, waktu: Date.now(), jumlah: h.jumlah, metode });
    await db.toko.update(k.tokoId, { piutang: h.piutang, jatuhTempo: h.jatuhTempo });
    return h.jumlah;
  });
}

/** Batalkan pembayaran susulan yang salah catat; piutang dan jatuh tempo dikembalikan. */
export async function batalBayar(bayarId: number): Promise<void> {
  await db.transaction('rw', [db.toko, db.kunjungan, db.bayar], async () => {
    const b = await db.bayar.get(bayarId);
    if (!b) return;
    const k = await db.kunjungan.get(b.kunjunganId);
    const toko = await db.toko.get(b.tokoId);
    if (!k || !toko) return;
    if ((await notaTerbaru(b.tokoId))?.id !== k.id) throw new Error('Sudah ada kunjungan baru; pembayaran ini tidak bisa dibatalkan lagi');
    const toko2 = { piutang: toko.piutang + b.jumlah, jatuhTempo: toko.jatuhTempo ?? k.jatuhTempo ?? akhirHari(Date.now()) };
    await db.bayar.delete(bayarId);
    await db.toko.update(b.tokoId, toko2);
  });
}

/** Ubah jatuh tempo nota terbaru (ikut menentukan penilaian telat toko). */
export async function ubahJatuhTempo(kunjunganId: number, jatuhTempo: number): Promise<void> {
  await db.transaction('rw', [db.toko, db.kunjungan], async () => {
    const k = await db.kunjungan.get(kunjunganId);
    if (!k) return;
    if ((await notaTerbaru(k.tokoId))?.id !== k.id) throw new Error('Jatuh tempo hanya bisa diubah di nota terbaru');
    const tempo = akhirHari(jatuhTempo);
    await db.kunjungan.update(kunjunganId, { jatuhTempo: tempo });
    const toko = await db.toko.get(k.tokoId);
    if (toko && toko.piutang > 0) await db.toko.update(k.tokoId, { jatuhTempo: tempo });
  });
}

export async function ubahCatatanNota(kunjunganId: number, teks: string): Promise<void> {
  await db.kunjungan.update(kunjunganId, { catatanNota: teks.trim() || undefined });
}

/** Titipan pertama ke toko (tanpa tagihan). */
export async function simpanTitipanAwal(tokoId: number, isi: { produkId: number; nama: string; harga: number; qty: number }[], catatan?: string): Promise<number> {
  return db.transaction('rw', [db.toko, db.stok, db.kunjungan, db.catatan], async () => {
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
    if (catatan?.trim()) await db.catatan.add({ tokoId, kunjunganId: id, waktu, teks: catatan.trim() });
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
  await db.transaction('rw', [db.toko, db.produk, db.stok, db.kunjungan, db.rekaman, db.catatan, db.bayar], async () => {
    await Promise.all([db.toko.clear(), db.produk.clear(), db.stok.clear(), db.kunjungan.clear(), db.rekaman.clear(), db.catatan.clear(), db.bayar.clear()]);
  });
  tandaiBerubah();
}

/**
 * Susun cadangan JSON. Tanpa argumen: foto dan rekaman ikut di dalamnya (berkas cadangan manual).
 * Dengan lampiranDrive: foto dan rekaman tidak ikut, cukup rujukan ke berkasnya di Drive
 * (kunci "foto-<idToko>" / "rekaman-<idRekaman>"), supaya cadangan harian tetap kecil.
 */
export async function ekspor(lampiranDrive?: Record<string, string>): Promise<string> {
  const toko = await Promise.all((await db.toko.toArray()).map(async (t) => {
    if (!lampiranDrive) return { ...t, foto: t.foto ? await blobKeDataUrl(t.foto) : undefined };
    const { foto, ...isi } = t;
    return { ...isi, fotoDrive: foto ? lampiranDrive[`foto-${t.id}`] : undefined };
  }));
  const rekaman = await Promise.all((await db.rekaman.toArray()).map(async (r) => {
    if (!lampiranDrive) return { ...r, audio: await blobKeDataUrl(r.audio) };
    const { audio: _a, ...isi } = r;
    return { ...isi, audioDrive: lampiranDrive[`rekaman-${r.id}`] };
  }));
  return JSON.stringify({
    app: 'ider', versi: 3, waktu: Date.now(),
    toko, rekaman, produk: await db.produk.toArray(), stok: await db.stok.toArray(), kunjungan: await db.kunjungan.toArray(),
    catatan: await db.catatan.toArray(),
    bayar: await db.bayar.toArray(),
  });
}

/** Pulihkan dari cadangan. ambil dipakai untuk mengunduh foto/rekaman yang disimpan terpisah di Drive. */
export async function impor(json: string, ambil?: (idBerkas: string) => Promise<Blob>) {
  const d = JSON.parse(json);
  if (d.app !== 'ider') throw new Error('Berkas ini bukan cadangan Ider');
  const unduh = async (id?: string) => (id && ambil ? ambil(id).catch(() => undefined) : undefined);
  const toko: Toko[] = await Promise.all(
    (d.toko as (Omit<Toko, 'foto'> & { foto?: string; fotoDrive?: string })[]).map(async ({ fotoDrive, ...t }) => ({
      ...t, foto: t.foto ? await dataUrlKeBlob(t.foto) : await unduh(fotoDrive),
    })),
  );
  const rekaman: Rekaman[] = (await Promise.all(
    ((d.rekaman ?? []) as (Omit<Rekaman, 'audio'> & { audio?: string; audioDrive?: string })[]).map(async ({ audioDrive, ...r }) => {
      const audio = r.audio ? await dataUrlKeBlob(r.audio) : await unduh(audioDrive);
      return audio ? { ...r, audio } : undefined; // rekaman yang berkasnya hilang dilewati
    }),
  )).filter((r): r is Rekaman => !!r);
  sedangImpor = true;
  try {
    await db.transaction('rw', [db.toko, db.produk, db.stok, db.kunjungan, db.rekaman, db.catatan, db.bayar], async () => {
      await Promise.all([db.toko.clear(), db.produk.clear(), db.stok.clear(), db.kunjungan.clear(), db.rekaman.clear(), db.catatan.clear(), db.bayar.clear()]);
      await db.toko.bulkAdd(toko);
      await db.produk.bulkAdd(d.produk);
      await db.stok.bulkAdd(d.stok);
      await db.kunjungan.bulkAdd(d.kunjungan);
      await db.rekaman.bulkAdd(rekaman);
      await db.catatan.bulkAdd(d.catatan ?? []); // cadangan versi 1 belum punya catatan
      await db.bayar.bulkAdd(d.bayar ?? []); // cadangan lama belum punya pembayaran susulan
    });
  } finally {
    setTimeout(() => { sedangImpor = false; }, 50);
  }
}
