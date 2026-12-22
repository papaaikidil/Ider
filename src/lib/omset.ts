import { nilaiTitip, sisaNota, type Nota } from './nota';

/*
 * Omset dari nota (dan catatan versi lama), dalam dua ukuran:
 * - Penjualan: nilai barang yang laku, dicatat pada hari penagihan (laku × harga).
 * - Uang masuk: uang yang benar-benar diterima, dicatat pada hari pembayaran (termasuk cicilan).
 * Hanya laporan: tidak mengubah angka toko maupun penilaiannya.
 */

export type Periode = 'hari' | 'minggu' | 'bulan' | 'tahun';
export interface Kejadian { waktu: number; jenis: 'jual' | 'masuk'; nilai: number; tokoId: number }

interface KunjunganLama { waktu: number; tagihan: number; dibayar: number; tokoId: number }
interface BayarLama { waktu: number; jumlah: number; tokoId: number }

export function kejadianOmset(notas: Nota[], lama: { kunjungan?: KunjunganLama[]; bayar?: BayarLama[] } = {}): Kejadian[] {
  const k: Kejadian[] = [];
  for (const n of notas) {
    if (n.status === 'ditagih' && !n.saldoAwal && n.ditagih && n.tagihan > 0) k.push({ waktu: n.ditagih, jenis: 'jual', nilai: n.tagihan, tokoId: n.tokoId });
    for (const p of n.pembayaran) if (p.jumlah > 0) k.push({ waktu: p.waktu, jenis: 'masuk', nilai: p.jumlah, tokoId: n.tokoId });
  }
  for (const v of lama.kunjungan ?? []) {
    if (v.tagihan > 0) k.push({ waktu: v.waktu, jenis: 'jual', nilai: v.tagihan, tokoId: v.tokoId });
    if (v.dibayar > 0) k.push({ waktu: v.waktu, jenis: 'masuk', nilai: v.dibayar, tokoId: v.tokoId });
  }
  for (const b of lama.bayar ?? []) if (b.jumlah > 0) k.push({ waktu: b.waktu, jenis: 'masuk', nilai: b.jumlah, tokoId: b.tokoId });
  return k;
}

/**
 * Tiga angka omset sejak awal: uang yang sudah diterima, sisa tagihan yang belum dibayar toko,
 * dan jumlah keduanya. Titipan yang belum ditagih dipisah karena belum jadi omset.
 */
export function totalOmset(notas: Nota[], lama: Parameters<typeof kejadianOmset>[1] = {}) {
  const diterima = kejadianOmset(notas, lama).filter((k) => k.jenis === 'masuk').reduce((a, k) => a + k.nilai, 0);
  const belum = notas.reduce((a, n) => a + sisaNota(n), 0);
  const titipan = notas.filter((n) => n.status === 'titip').reduce((a, n) => a + nilaiTitip(n), 0);
  return { keseluruhan: diterima + belum, diterima, belum, titipan };
}

/** Awal periode (waktu lokal). Minggu dimulai Senin. */
export function awalPeriode(w: number, p: Periode): number {
  const d = new Date(w);
  d.setHours(0, 0, 0, 0);
  if (p === 'minggu') d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  if (p === 'bulan') d.setDate(1);
  if (p === 'tahun') d.setMonth(0, 1);
  return d.getTime();
}

/** Awal periode yang bergeser n langkah (negatif = ke belakang). */
export function geserPeriode(awal: number, p: Periode, n: number): number {
  const d = new Date(awal);
  if (p === 'hari') d.setDate(d.getDate() + n);
  if (p === 'minggu') d.setDate(d.getDate() + 7 * n);
  if (p === 'bulan') d.setMonth(d.getMonth() + n, 1);
  if (p === 'tahun') d.setFullYear(d.getFullYear() + n, 0, 1);
  return d.getTime();
}

export interface RingkasPeriode { awal: number; akhir: number; jual: number; masuk: number; toko: number; tagih: number }

/** `jumlah` periode terakhir sampai periode sekarang, terbaru dulu. `akhir` eksklusif. */
export function ringkasPeriode(kej: Kejadian[], p: Periode, jumlah: number, now = Date.now()): RingkasPeriode[] {
  const kini = awalPeriode(now, p);
  const hasil: RingkasPeriode[] = [];
  for (let i = 0; i < jumlah; i++) {
    const awal = geserPeriode(kini, p, -i);
    const akhir = geserPeriode(awal, p, 1);
    const isi = kej.filter((x) => x.waktu >= awal && x.waktu < akhir);
    hasil.push({
      awal, akhir,
      jual: isi.filter((x) => x.jenis === 'jual').reduce((a, x) => a + x.nilai, 0),
      masuk: isi.filter((x) => x.jenis === 'masuk').reduce((a, x) => a + x.nilai, 0),
      toko: new Set(isi.map((x) => x.tokoId)).size,
      tagih: isi.filter((x) => x.jenis === 'jual').length,
    });
  }
  return hasil;
}

/** Rincian per toko dalam satu periode, penjualan terbesar dulu. */
export function rincianToko(kej: Kejadian[], awal: number, akhir: number): { tokoId: number; jual: number; masuk: number }[] {
  const m = new Map<number, { tokoId: number; jual: number; masuk: number }>();
  for (const x of kej) {
    if (x.waktu < awal || x.waktu >= akhir) continue;
    const r = m.get(x.tokoId) ?? { tokoId: x.tokoId, jual: 0, masuk: 0 };
    r[x.jenis] += x.nilai;
    m.set(x.tokoId, r);
  }
  return [...m.values()].sort((a, b) => b.jual - a.jual || b.masuk - a.masuk);
}

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const BULAN_PANJANG = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

/** Nama periode untuk daftar: "Sen, 22 Des", "21–27 Des", "Desember 2026", "2026". */
export function labelPeriode(awal: number, p: Periode): string {
  const d = new Date(awal);
  if (p === 'hari') return `${HARI[d.getDay()]}, ${d.getDate()} ${BULAN[d.getMonth()]}`;
  if (p === 'minggu') {
    const e = new Date(geserPeriode(awal, 'hari', 6));
    return d.getMonth() === e.getMonth() ? `${d.getDate()}–${e.getDate()} ${BULAN[e.getMonth()]}` : `${d.getDate()} ${BULAN[d.getMonth()]} – ${e.getDate()} ${BULAN[e.getMonth()]}`;
  }
  if (p === 'bulan') return `${BULAN_PANJANG[d.getMonth()]} ${d.getFullYear()}`;
  return String(d.getFullYear());
}

/** Label pendek di bawah batang grafik. */
export function labelBatang(awal: number, p: Periode): string {
  const d = new Date(awal);
  if (p === 'hari') return String(d.getDate());
  if (p === 'minggu') return `${d.getDate()}/${d.getMonth() + 1}`;
  if (p === 'bulan') return BULAN[d.getMonth()];
  return String(d.getFullYear()).slice(2);
}

/** Piutang yang masih tertagih (sisa semua nota), untuk konteks di layar omset. */
export const sisaPiutang = (notas: Nota[]) => notas.reduce((a, n) => a + (n.status === 'ditagih' ? sisaNota(n) : 0), 0);
