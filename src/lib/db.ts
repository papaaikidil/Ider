import Dexie, { type Table } from 'dexie';
import { akhirHari, DAY, nomorNota } from './format';
import type { ItemHitung, ModeBayar } from './hitung';
import { bayarNota, gabungJadwal, hitungTagih, notaDariDataLama, rencanaTerlaksana, ringkasToko, type ItemNota, type Nota, type Rencana } from './nota';
import { getSettings, setSettings } from './settings';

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
  jadwal?: number; // kunjungan berikutnya: tanggal tagih titipan / jatuh tempo bayar / rencana manual, mana yang lebih dulu
  rencana?: Rencana; // rencana kunjungan yang dijadwalkan sendiri (juga untuk toko prospek)
  kunjunganTerakhir?: number;
  lakuTerakhir?: number;
  returTerakhir?: number;
  /** Terakhir kali ditandai menolak dititipi; `rencana` disimpan supaya tanda bisa dibatalkan. */
  menolak?: { waktu: number; rencana?: Rencana };
  stokQty: number;
  stokNilai: number;
  /** Riwayat dari versi sebelum nota, supaya penilaian toko lama tidak hilang. */
  lama?: { kunjunganTerakhir?: number; lakuTerakhir?: number; returTerakhir?: number };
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
  nota!: Table<Nota, number>;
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
    // v4: alur berbasis nota. Stok dan piutang lama dipindah menjadi nota.
    this.version(4).stores({ nota: '++id, tokoId, status, dibuat' }).upgrade(async (tx) => {
      const toko = await tx.table('toko').toArray();
      const stok = await tx.table('stok').toArray();
      const produk = await tx.table('produk').toArray();
      let urut = 900;
      const notas = notaDariDataLama(toko, stok, produk, (w) => nomorNota(w, ++urut));
      await tx.table('nota').bulkAdd(notas);
      for (const t of toko) {
        await tx.table('toko').update(t.id, { lama: { kunjunganTerakhir: t.kunjunganTerakhir, lakuTerakhir: t.lakuTerakhir, returTerakhir: t.returTerakhir } });
      }
    });
    // v5: jadwal kunjungan diambil dari tanggal tagih nota dan jatuh tempo bayar
    this.version(5).stores({}).upgrade(async (tx) => {
      for (const t of (await tx.table('toko').toArray()) as Toko[]) {
        const notas = (await tx.table('nota').where('tokoId').equals(t.id!).toArray()) as Nota[];
        await tx.table('toko').update(t.id, { jadwal: ringkasToko(notas, t.siklusHari ?? getSettings().siklus).jadwal });
      }
    });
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
for (const tb of [db.toko, db.produk, db.stok, db.kunjungan, db.rekaman, db.catatan, db.bayar, db.nota] as unknown as Table<unknown, unknown>[]) {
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

/**
 * Tanggal kunjungan berikutnya: tanggal tagih titipan atau jatuh tempo bayar yang paling dulu.
 * Toko tanpa titipan dan tanpa sisa bayar dijadwalkan ulang sesuai jarak kunjungan; prospek tidak dijadwalkan.
 */
export function jadwalBerikut(t: Toko): number | undefined {
  if (t.jadwal !== undefined) return t.jadwal;
  if (!t.kunjunganTerakhir) return undefined;
  return akhirHari(t.kunjunganTerakhir + siklusToko(t) * DAY);
}

export async function tambahToko(d: Pick<Toko, 'nama' | 'pemilik' | 'hp' | 'alamat' | 'lat' | 'lng' | 'akurasi' | 'foto'>) {
  return db.toko.add({ ...d, aktif: true, dibuat: Date.now(), piutang: 0, stokQty: 0, stokNilai: 0 });
}

/* ---------- Nota: titip → tagih → bayar ---------- */

const awalHari = (w: number) => new Date(w).setHours(0, 0, 0, 0);

/** Nomor nota berikutnya hari itu (IDR-YYYYMMDD-NNN). */
const KUNCI_NOMOR = 'ider.nomorNota';
/** Nomor nota tidak pernah dipakai ulang, juga setelah nota dihapus (gambarnya mungkin sudah terkirim). */
async function nomorBaru(waktu: number): Promise<string> {
  const awalan = nomorNota(waktu, 0).slice(0, -3);
  const hariIni = await db.nota.where('dibuat').aboveOrEqual(awalHari(waktu)).toArray();
  const dariDb = Math.max(0, ...hariIni.filter((n) => n.nomor.startsWith(awalan)).map((n) => parseInt(n.nomor.slice(awalan.length), 10) || 0));
  const lama = await db.kunjungan.where('waktu').aboveOrEqual(awalHari(waktu)).count();
  let tercatat = 0;
  try { tercatat = (JSON.parse(localStorage.getItem(KUNCI_NOMOR) ?? '{}') as Record<string, number>)[awalan] ?? 0; } catch { /* abaikan */ }
  const n = Math.max(dariDb, lama, tercatat) + 1;
  try { localStorage.setItem(KUNCI_NOMOR, JSON.stringify({ [awalan]: n })); } catch { /* abaikan */ }
  return nomorNota(waktu, n);
}

/**
 * Hitung ulang semua angka toko dari notanya. Dipanggil di dalam transaksi setiap kali nota berubah,
 * jadi penilaian toko (telat, lambat laku, retur tinggi, jadwal) selalu sesuai isi nota.
 */
export async function hitungUlangToko(tokoId: number) {
  const toko = await db.toko.get(tokoId);
  if (!toko) return;
  const r = ringkasToko(await db.nota.where('tokoId').equals(tokoId).toArray(), siklusToko(toko));
  const lama = toko.lama;
  await db.toko.update(tokoId, {
    piutang: r.piutang,
    jatuhTempo: r.jatuhTempo,
    jadwal: gabungJadwal(r.jadwal, toko.rencana),
    stokQty: r.stokQty,
    stokNilai: r.stokNilai,
    kunjunganTerakhir: Math.max(r.kunjunganTerakhir ?? 0, lama?.kunjunganTerakhir ?? 0) || undefined,
    lakuTerakhir: r.lakuTerakhir ?? lama?.lakuTerakhir,
    returTerakhir: r.returTerakhir ?? lama?.returTerakhir,
  });
}

const tabelNota = () => [db.nota, db.toko, db.kunjungan] as const;

/** Jadwalkan kunjungan sendiri (tanggal + keperluan), atau hapus rencananya bila `rencana` kosong. */
export async function aturRencana(tokoId: number, rencana?: Rencana) {
  await db.transaction('rw', [...tabelNota()], async () => {
    await db.toko.update(tokoId, { rencana: rencana ? { tanggal: akhirHari(rencana.tanggal), catatan: rencana.catatan?.trim() || undefined } : undefined });
    await hitungUlangToko(tokoId);
  });
}

/** Saat titip/tagih: rencana kunjungan yang tanggalnya sudah tiba dianggap terlaksana. */
async function tutupRencana(tokoId: number, waktu: number) {
  const t = await db.toko.get(tokoId);
  if (t && rencanaTerlaksana(t.rencana, waktu)) await db.toko.update(tokoId, { rencana: undefined });
}

/**
 * Tandai (atau batalkan) toko menolak dititipi hari ini. Rencana kunjungan yang sudah tiba dianggap selesai;
 * piutang, warna, dan penilaian toko tidak berubah.
 */
export async function tandaiMenolak(tokoId: number, menolak: boolean, waktu = Date.now()) {
  await db.transaction('rw', [...tabelNota()], async () => {
    const t = await db.toko.get(tokoId);
    if (!t) return;
    const tutup = menolak && rencanaTerlaksana(t.rencana, waktu);
    await db.toko.update(tokoId, menolak
      ? { menolak: { waktu, rencana: tutup ? t.rencana : t.menolak?.rencana }, ...(tutup ? { rencana: undefined } : {}) }
      : { menolak: undefined, rencana: t.rencana ?? t.menolak?.rencana });
    await hitungUlangToko(tokoId);
  });
}

/** Hitung ulang semua toko, mis. setelah jarak kunjungan standar diubah. */
export async function hitungUlangSemua() {
  await db.transaction('rw', [...tabelNota()], async () => {
    for (const t of await db.toko.toArray()) await hitungUlangToko(t.id!);
  });
}

/** Ubah rencana tanggal tagih nota yang belum ditagih. */
export async function ubahTanggalTagih(notaId: number, tanggal: number) {
  await db.transaction('rw', [...tabelNota()], async () => {
    const n = await db.nota.get(notaId);
    if (!n || n.status !== 'titip') throw new Error('Nota ini sudah ditagih');
    await db.nota.update(notaId, { tanggalTagih: akhirHari(tanggal) });
    await hitungUlangToko(n.tokoId);
  });
}

/** Titip barang: membuat nota baru berstatus "belum ditagih". */
export async function buatNotaTitip(tokoId: number, items: ItemNota[], catatan?: string, asal?: number, tanggalTagih?: number): Promise<number> {
  const isi = items.filter((i) => i.titip > 0).map(({ produkId, nama, harga, titip }) => ({ produkId, nama, harga, titip }));
  if (!isi.length) throw new Error('Belum ada barang yang dititip');
  return db.transaction('rw', [...tabelNota()], async () => {
    const waktu = Date.now();
    const id = await db.nota.add({ tokoId, nomor: await nomorBaru(waktu), dibuat: waktu, tanggalTagih: tanggalTagih !== undefined ? akhirHari(tanggalTagih) : undefined, items: isi, status: 'titip', tagihan: 0, pembayaran: [], catatan: catatan?.trim() || undefined, asal });
    if (asal) await db.nota.update(asal, { lanjutan: id, sisaBarang: 'titip' });
    await tutupRencana(tokoId, waktu);
    await hitungUlangToko(tokoId);
    return id;
  });
}

/** Ubah isi titipan selama belum ditagih (salah hitung saat titip). */
export async function ubahTitipan(notaId: number, items: ItemNota[], catatan?: string, tanggalTagih?: number) {
  const isi = items.filter((i) => i.titip > 0).map(({ produkId, nama, harga, titip }) => ({ produkId, nama, harga, titip }));
  if (!isi.length) throw new Error('Belum ada barang yang dititip');
  await db.transaction('rw', [...tabelNota()], async () => {
    const n = await db.nota.get(notaId);
    if (!n || n.status !== 'titip') throw new Error('Nota yang sudah ditagih tidak bisa diubah titipannya');
    await db.nota.update(notaId, { items: isi, catatan: catatan?.trim() || undefined, ...(tanggalTagih !== undefined ? { tanggalTagih: akhirHari(tanggalTagih) } : {}) });
    await hitungUlangToko(n.tokoId);
  });
}

/** Hapus nota titip yang salah buat (hanya bila belum ditagih). */
export async function hapusNotaTitip(notaId: number) {
  await db.transaction('rw', [...tabelNota()], async () => {
    const n = await db.nota.get(notaId);
    if (!n || n.status !== 'titip') throw new Error('Nota yang sudah ditagih tidak bisa dihapus');
    await db.nota.delete(notaId);
    if (n.asal) await db.nota.update(n.asal, { lanjutan: undefined, sisaBarang: 'pulang' });
    await hitungUlangToko(n.tokoId);
  });
}

export interface InputTagih {
  sisa: { produkId: number; sisa: number; rusak: number }[]; // dihitung di rak
  bayar: number;
  metode: 'tunai' | 'transfer';
  jatuhTempo?: number; // bila masih ada sisa piutang; kosong = jadwal kunjungan berikutnya
  catatan?: string;
  titipLagi: ItemNota[]; // barang yang ditinggal di toko untuk nota berikutnya (sisa + barang baru)
  tagihLagi?: number; // tanggal tagih nota titip berikutnya; kosong = jarak kunjungan toko
}

/** Tagih nota: hitung yang laku, catat uang yang diterima, lalu titipkan lagi sisa/barang baru di nota baru. */
export async function tagihNota(notaId: number, inp: InputTagih): Promise<{ lanjutan?: number }> {
  return db.transaction('rw', [...tabelNota()], async () => {
    const n = await db.nota.get(notaId);
    if (!n) throw new Error('Nota tidak ditemukan');
    if (n.status !== 'titip') throw new Error('Nota ini sudah ditagih');
    const toko = await db.toko.get(n.tokoId);
    const items = n.items.map((i) => {
      const s = inp.sisa.find((x) => x.produkId === i.produkId);
      return { ...i, sisa: s?.sisa ?? i.titip, rusak: s?.rusak ?? 0 };
    });
    const h = hitungTagih(items);
    if (h.adaLebih) throw new Error('Ada sisa barang yang lebih banyak dari titipan. Cek ulang hitungannya.');
    const waktu = Date.now();
    const siklus = toko?.siklusHari ?? getSettings().siklus;
    const tempo = inp.jatuhTempo ?? akhirHari(waktu + siklus * DAY);
    const b = bayarNota({ status: 'ditagih', tagihan: h.tagihan, pembayaran: [], jatuhTempo: tempo }, inp.bayar, inp.metode, waktu);
    const titipLagi = inp.titipLagi.filter((i) => i.titip > 0);
    await db.nota.update(notaId, {
      items, status: 'ditagih', ditagih: waktu, tagihan: h.tagihan, pembayaran: b.pembayaran,
      jatuhTempo: b.jatuhTempo, tempoAwal: tempo, catatan: inp.catatan?.trim() || undefined,
      sisaBarang: titipLagi.length ? 'titip' : 'pulang',
    });
    let lanjutan: number | undefined;
    if (titipLagi.length) {
      lanjutan = await db.nota.add({
        tokoId: n.tokoId, nomor: await nomorBaru(waktu), dibuat: waktu, status: 'titip', tagihan: 0, pembayaran: [], asal: notaId,
        tanggalTagih: akhirHari(inp.tagihLagi ?? waktu + siklus * DAY),
        items: titipLagi.map(({ produkId, nama, harga, titip }) => ({ produkId, nama, harga, titip })),
      });
      await db.nota.update(notaId, { lanjutan });
    }
    await tutupRencana(n.tokoId, waktu);
    await hitungUlangToko(n.tokoId);
    return { lanjutan };
  });
}

/** Batalkan penagihan yang salah (hanya bila titipan lanjutannya belum ditagih). */
export async function batalTagih(notaId: number) {
  await db.transaction('rw', [...tabelNota()], async () => {
    const n = await db.nota.get(notaId);
    if (!n || n.status !== 'ditagih' || n.saldoAwal) throw new Error('Nota ini tidak bisa dibatalkan penagihannya');
    if (n.lanjutan) {
      const l = await db.nota.get(n.lanjutan);
      if (l && l.status !== 'titip') throw new Error('Titipan berikutnya sudah ditagih, penagihan ini tidak bisa dibatalkan');
      if (l) await db.nota.delete(l.id!);
    }
    await db.nota.update(notaId, {
      status: 'titip', ditagih: undefined, tagihan: 0, pembayaran: [], jatuhTempo: undefined, tempoAwal: undefined,
      sisaBarang: undefined, lanjutan: undefined, items: n.items.map(({ produkId, nama, harga, titip }) => ({ produkId, nama, harga, titip })),
    });
    await hitungUlangToko(n.tokoId);
  });
}

/** Catat cicilan/pelunasan di nota yang sudah ditagih. */
export async function catatBayarNota(notaId: number, jumlah: number, metode: 'tunai' | 'transfer'): Promise<number> {
  return db.transaction('rw', [...tabelNota()], async () => {
    const n = await db.nota.get(notaId);
    if (!n || n.status !== 'ditagih') throw new Error('Nota belum ditagih');
    const b = bayarNota(n, jumlah, metode);
    if (b.bayar <= 0) throw new Error('Nota ini sudah lunas');
    await db.nota.update(notaId, { pembayaran: b.pembayaran, jatuhTempo: b.jatuhTempo });
    await hitungUlangToko(n.tokoId);
    return b.bayar;
  });
}

/** Batalkan satu pembayaran yang salah catat; jatuh tempo dikembalikan. */
export async function batalBayarNota(notaId: number, index: number) {
  await db.transaction('rw', [...tabelNota()], async () => {
    const n = await db.nota.get(notaId);
    if (!n) return;
    const pembayaran = n.pembayaran.filter((_, i) => i !== index);
    await db.nota.update(notaId, { pembayaran, jatuhTempo: n.jatuhTempo ?? n.tempoAwal ?? akhirHari(Date.now()) });
    await hitungUlangToko(n.tokoId);
  });
}

export async function ubahTempoNota(notaId: number, tempo: number) {
  await db.transaction('rw', [...tabelNota()], async () => {
    const n = await db.nota.get(notaId);
    if (!n) return;
    await db.nota.update(notaId, { jatuhTempo: akhirHari(tempo), tempoAwal: akhirHari(tempo) });
    await hitungUlangToko(n.tokoId);
  });
}

export async function ubahCatatanNotaTitip(notaId: number, teks: string) {
  await db.nota.update(notaId, { catatan: teks.trim() || undefined });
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
    { nama: 'Toko Berkah Jaya', pemilik: 'Bu Siti', hari: 14, tagih: 0, telat: 0, utang: 0.4, dx: 0.004, dy: 0.002, laku: 0.7 },
    { nama: 'Warung Bu Darmi', pemilik: 'Bu Darmi', hari: 20, tagih: -2, telat: 9, utang: 1, dx: -0.008, dy: 0.006, laku: 0.6 },
    { nama: 'Toko Sumber Rejeki', pemilik: 'Pak Hadi', hari: 15, tagih: 1, telat: 0, utang: 0.5, dx: 0.011, dy: -0.004, laku: 0.2 },
    { nama: 'Toko Makmur', pemilik: 'Pak Joko', hari: 6, tagih: 2, telat: 0, utang: 0, dx: -0.013, dy: -0.002, laku: 0.8 },
    { nama: 'Toko Lestari', pemilik: 'Bu Ani', hari: 3, tagih: 11, telat: 0, utang: 0, dx: -0.002, dy: -0.009, laku: 0.9 },
    { nama: 'Warung Pak Kasno', pemilik: 'Pak Kasno', hari: 40, tagih: 0, telat: 20, utang: 1, dx: 0.015, dy: 0.009, laku: 0.5 },
  ];
  let urut = 0;
  for (const c of contoh) {
    const id = await db.toko.add({
      nama: c.nama, pemilik: c.pemilik, hp: '081234567890', alamat: '', lat: pusat.lat + c.dy, lng: pusat.lng + c.dx,
      aktif: true, dibuat: now - 60 * DAY, piutang: 0, stokQty: 0, stokNilai: 0,
    });
    const waktu = now - c.hari * DAY;
    const isi = (k: number) => 6 + ((id + k) % 4) * 4;
    // nota lalu: sudah ditagih, sebagian belum dibayar
    const items = pid.map((p, k) => ({ produkId: p, nama: produk[k].nama, harga: produk[k].harga, titip: isi(k) + 4, sisa: Math.round((isi(k) + 4) * (1 - c.laku)), rusak: 0 }));
    const tagihan = hitungTagih(items).tagihan;
    const belum = Math.round((tagihan * c.utang) / 500) * 500;
    const lalu = await db.nota.add({
      tokoId: id, nomor: nomorNota(waktu - 14 * DAY, ++urut), dibuat: waktu - 14 * DAY, items, status: 'ditagih', ditagih: waktu, tagihan,
      pembayaran: tagihan - belum > 0 ? [{ waktu, jumlah: tagihan - belum, metode: 'tunai' }] : [],
      jatuhTempo: belum > 0 ? (c.telat > 0 ? akhirHari(now - c.telat * DAY) : akhirHari(now + 5 * DAY)) : undefined, sisaBarang: 'titip',
    });
    // nota sekarang: barang yang masih dititip
    const kini = await db.nota.add({ tokoId: id, nomor: nomorNota(waktu, ++urut), dibuat: waktu, tanggalTagih: akhirHari(now + c.tagih * DAY), status: 'titip', tagihan: 0, pembayaran: [], asal: lalu,
      items: pid.map((p, k) => ({ produkId: p, nama: produk[k].nama, harga: produk[k].harga, titip: isi(k) })) });
    await db.nota.update(lalu, { lanjutan: kini });
    await hitungUlangToko(id);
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
  await db.transaction('rw', [db.toko, db.produk, db.stok, db.kunjungan, db.rekaman, db.catatan, db.bayar, db.nota], async () => {
    await Promise.all([db.toko.clear(), db.produk.clear(), db.stok.clear(), db.kunjungan.clear(), db.rekaman.clear(), db.catatan.clear(), db.bayar.clear(), db.nota.clear()]);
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
    profil: profilCadangan(),
    toko, rekaman, produk: await db.produk.toArray(), stok: await db.stok.toArray(), kunjungan: await db.kunjungan.toArray(),
    catatan: await db.catatan.toArray(),
    bayar: await db.bayar.toArray(),
    nota: await db.nota.toArray(),
  });
}

/** Data profil dan nota yang ikut dicadangkan (disimpan di pengaturan, bukan di database). */
function profilCadangan() {
  const { nama, usaha, hp, alamat, fotoProfil, siklus } = getSettings();
  return { nama, usaha, hp, alamat, fotoProfil, siklus };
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
  // profil dipulihkan hanya untuk isian yang tidak kosong; cadangan lama tidak punya profil
  if (d.profil) setSettings(Object.fromEntries(Object.entries(d.profil as Record<string, unknown>).filter(([, v]) => !!v)));
  sedangImpor = true;
  try {
    // Cadangan dari sebelum versi nota: stok dan piutang dipindah menjadi nota.
    let urut = 900;
    const nota: Nota[] = d.nota ?? notaDariDataLama(toko, d.stok ?? [], d.produk ?? [], (w) => nomorNota(w, ++urut));
    if (!d.nota) for (const t of toko) t.lama = { kunjunganTerakhir: t.kunjunganTerakhir, lakuTerakhir: t.lakuTerakhir, returTerakhir: t.returTerakhir };
    await db.transaction('rw', [db.toko, db.produk, db.stok, db.kunjungan, db.rekaman, db.catatan, db.bayar, db.nota], async () => {
      await Promise.all([db.toko.clear(), db.produk.clear(), db.stok.clear(), db.kunjungan.clear(), db.rekaman.clear(), db.catatan.clear(), db.bayar.clear(), db.nota.clear()]);
      await db.toko.bulkAdd(toko);
      await db.produk.bulkAdd(d.produk);
      await db.stok.bulkAdd(d.stok);
      await db.kunjungan.bulkAdd(d.kunjungan);
      await db.rekaman.bulkAdd(rekaman);
      await db.catatan.bulkAdd(d.catatan ?? []); // cadangan versi 1 belum punya catatan
      await db.bayar.bulkAdd(d.bayar ?? []); // cadangan lama belum punya pembayaran susulan
      await db.nota.bulkAdd(nota);
      for (const t of await db.toko.toArray()) await hitungUlangToko(t.id!); // jadwal & penilaian sesuai versi ini
    });
  } finally {
    setTimeout(() => { sedangImpor = false; }, 50);
  }
}
