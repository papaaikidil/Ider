/*
 * Nota adalah pusat alur titip-tagih:
 *   1. Titip barang  → nota dibuat, status "titip" (barang ada di toko, belum ditagih)
 *   2. Tagih nota    → sisa barang di rak dihitung; laku = titip − sisa; tagihan = laku × harga
 *   3. Pembayaran    → saat menagih dan cicilan berikutnya, semuanya dicatat di nota yang sama
 * Semua angka toko (piutang, jatuh tempo, barang di toko, laku/retur terakhir) dihitung ulang dari nota
 * lewat ringkasToko(), supaya penilaian toko selalu konsisten dengan isi nota.
 */

export interface ItemNota {
  produkId: number;
  nama: string;
  harga: number; // harga saat dititip
  titip: number; // jumlah yang dititipkan di nota ini
  sisa?: number; // diisi saat ditagih: masih ada di rak (termasuk yang rusak)
  rusak?: number; // dari sisa: rusak/kedaluwarsa, ditarik, tidak ditagih
}

export interface PembayaranNota { waktu: number; jumlah: number; metode: 'tunai' | 'transfer' }

export interface Nota {
  id?: number;
  tokoId: number;
  nomor: string;
  dibuat: number; // waktu titip
  tanggalTagih?: number; // rencana datang menagih titipan ini (akhir hari), dipilih saat titip
  items: ItemNota[];
  status: 'titip' | 'ditagih';
  ditagih?: number; // waktu ditagih
  tagihan: number; // 0 sebelum ditagih
  pembayaran: PembayaranNota[];
  jatuhTempo?: number; // akhir hari batas bayar sisa (hilang bila lunas)
  tempoAwal?: number; // jatuh tempo yang dipilih, untuk dikembalikan bila pembayaran dibatalkan
  catatan?: string; // tercetak di nota
  sisaBarang?: 'titip' | 'pulang'; // nasib sisa barang bagus setelah ditagih
  lanjutan?: number; // id nota titip baru yang berisi sisa barang
  asal?: number; // id nota sebelumnya bila nota ini berisi sisa barang
  saldoAwal?: boolean; // piutang lama yang dipindahkan dari versi sebelumnya
}

/* ---------- Penagihan ---------- */

export interface BarisTagih extends ItemNota { sisa: number; rusak: number; laku: number; subtotal: number; sisaBaik: number; lebih: boolean }

/** Hitung tagihan dari sisa barang di rak. Sisa lebih dari titipan ditandai (salah hitung). */
export function hitungTagih(items: ItemNota[]) {
  const baris: BarisTagih[] = items.map((i) => {
    const sisa = Math.max(0, i.sisa ?? i.titip);
    const rusak = Math.max(0, Math.min(i.rusak ?? 0, sisa));
    const lebih = sisa > i.titip;
    const laku = lebih ? 0 : i.titip - sisa;
    return { ...i, sisa, rusak, laku, subtotal: laku * i.harga, sisaBaik: sisa - rusak, lebih };
  });
  const jumlah = (f: (b: BarisTagih) => number) => baris.reduce((a, b) => a + f(b), 0);
  return {
    baris,
    tagihan: jumlah((b) => b.subtotal),
    totalTitip: jumlah((b) => b.titip),
    totalLaku: jumlah((b) => b.laku),
    totalRusak: jumlah((b) => b.rusak),
    sisaBaikQty: jumlah((b) => b.sisaBaik),
    sisaBaikNilai: jumlah((b) => b.sisaBaik * b.harga),
    adaLebih: baris.some((b) => b.lebih),
  };
}

export const totalDibayar = (n: Pick<Nota, 'pembayaran'>) => n.pembayaran.reduce((a, p) => a + p.jumlah, 0);
export const sisaNota = (n: Pick<Nota, 'tagihan' | 'pembayaran' | 'status'>) => (n.status === 'ditagih' ? Math.max(0, n.tagihan - totalDibayar(n)) : 0);
export const nilaiTitip = (n: Pick<Nota, 'items'>) => n.items.reduce((a, i) => a + i.titip * i.harga, 0);
export const qtyTitip = (n: Pick<Nota, 'items'>) => n.items.reduce((a, i) => a + i.titip, 0);

export type StatusNota = 'titip' | 'lunas' | 'dicicil' | 'belum' | 'tanpa';

export function statusNota(n: Pick<Nota, 'status' | 'tagihan' | 'pembayaran'>): StatusNota {
  if (n.status === 'titip') return 'titip';
  if (n.tagihan <= 0) return 'tanpa';
  const dibayar = totalDibayar(n);
  if (dibayar >= n.tagihan) return 'lunas';
  return dibayar > 0 ? 'dicicil' : 'belum';
}

export const LABEL_NOTA: Record<StatusNota, string> = {
  titip: 'Belum ditagih', lunas: 'Lunas', dicicil: 'Dicicil', belum: 'Belum dibayar', tanpa: 'Tidak ada yang laku',
};

/** Pembayaran baru tidak boleh melebihi sisa; lunas menghapus jatuh tempo. */
export function bayarNota(n: Pick<Nota, 'tagihan' | 'pembayaran' | 'status' | 'jatuhTempo'>, jumlah: number, metode: 'tunai' | 'transfer', waktu = Date.now()) {
  const bayar = Math.max(0, Math.min(Math.round(jumlah), sisaNota(n)));
  const pembayaran = bayar > 0 ? [...n.pembayaran, { waktu, jumlah: bayar, metode }] : n.pembayaran;
  const sisa = Math.max(0, n.tagihan - pembayaran.reduce((a, p) => a + p.jumlah, 0));
  return { bayar, pembayaran, jatuhTempo: sisa > 0 ? n.jatuhTempo : undefined };
}

/* ---------- Ringkasan toko (dasar penilaian) ---------- */

export interface RingkasToko {
  piutang: number;
  jatuhTempo?: number;
  jadwal?: number; // kunjungan berikutnya: tanggal tagih titipan atau jatuh tempo bayar, mana yang lebih dulu
  stokQty: number;
  stokNilai: number;
  kunjunganTerakhir?: number;
  lakuTerakhir?: number;
  returTerakhir?: number;
}

/**
 * Angka toko dari semua notanya:
 * - piutang: jumlah sisa semua nota yang sudah ditagih
 * - jatuh tempo: yang paling awal di antara nota yang masih bersisa (penentu "telat")
 * - barang di toko: semua nota yang belum ditagih
 * - laku/retur terakhir: dari nota yang terakhir ditagih (penentu "lambat laku" dan "retur tinggi")
 * - kunjungan terakhir: titip atau tagih paling akhir
 * - jadwal: tanggal paling awal dari agenda semua nota (tagih titipan / ambil sisa bayar)
 */
export function ringkasToko(notas: Nota[], siklusHari = 14): RingkasToko {
  let piutang = 0, stokQty = 0, stokNilai = 0;
  let jatuhTempo: number | undefined, kunjunganTerakhir: number | undefined;
  let terakhirTagih: Nota | undefined;
  for (const n of notas) {
    const sisa = sisaNota(n);
    piutang += sisa;
    if (sisa > 0) {
      const jt = n.jatuhTempo ?? n.ditagih ?? n.dibuat;
      jatuhTempo = jatuhTempo === undefined ? jt : Math.min(jatuhTempo, jt);
    }
    if (n.status === 'titip') { stokQty += qtyTitip(n); stokNilai += nilaiTitip(n); }
    kunjunganTerakhir = Math.max(kunjunganTerakhir ?? 0, n.dibuat, n.ditagih ?? 0);
    if (n.status === 'ditagih' && !n.saldoAwal && (!terakhirTagih || (n.ditagih ?? 0) > (terakhirTagih.ditagih ?? 0))) terakhirTagih = n;
  }
  let lakuTerakhir: number | undefined, returTerakhir: number | undefined;
  if (terakhirTagih) {
    const h = hitungTagih(terakhirTagih.items);
    lakuTerakhir = h.totalTitip ? h.totalLaku / h.totalTitip : undefined;
    returTerakhir = h.totalTitip ? h.totalRusak / h.totalTitip : undefined;
  }
  const tanggal = notas.map((n) => agendaNota(n, siklusHari)?.tanggal).filter((x): x is number => x !== undefined);
  const jadwal = tanggal.length ? Math.min(...tanggal) : undefined;
  return { piutang, jatuhTempo, jadwal, stokQty, stokNilai, kunjunganTerakhir, lakuTerakhir, returTerakhir };
}

/* ---------- Jadwal kunjungan ---------- */

const HARI = 86_400_000;
export const akhirHariIni = (w: number) => new Date(w).setHours(23, 59, 59, 999);

/** Tanggal tagih titipan; nota lama tanpa tanggal memakai waktu titip + jarak kunjungan toko. */
export const tanggalTagihNota = (n: Pick<Nota, 'tanggalTagih' | 'dibuat'>, siklusHari: number) => n.tanggalTagih ?? akhirHariIni(n.dibuat + siklusHari * HARI);

export interface AgendaNota { jenis: 'tagih' | 'bayar'; tanggal: number; nilai: number }

/** Alasan datang ke toko karena nota ini: menagih titipan, atau mengambil sisa pembayaran yang jatuh tempo. */
export function agendaNota(n: Nota, siklusHari: number): AgendaNota | null {
  if (n.status === 'titip') return { jenis: 'tagih', tanggal: tanggalTagihNota(n, siklusHari), nilai: nilaiTitip(n) };
  const sisa = sisaNota(n);
  if (sisa > 0 && n.jatuhTempo !== undefined) return { jenis: 'bayar', tanggal: n.jatuhTempo, nilai: sisa };
  return null;
}

export type Hari = 'hariIni' | 'besok' | 'lusa';
/** Kelompok jadwal: hari ini (termasuk yang terlewat), besok, lusa; selebihnya null. */
export function kelompokHari(tanggal: number, now = Date.now()): Hari | null {
  const hariIni = akhirHariIni(now);
  if (tanggal <= hariIni) return 'hariIni';
  const besok = akhirHariIni(hariIni + 1);
  if (tanggal <= besok) return 'besok';
  if (tanggal <= akhirHariIni(besok + 1)) return 'lusa';
  return null;
}

/** Berapa hari jadwal sudah terlewat (0 bila belum). */
export const hariTerlewat = (tanggal: number, now = Date.now()) => (tanggal >= new Date(now).setHours(0, 0, 0, 0) ? 0 : Math.ceil((new Date(now).setHours(0, 0, 0, 0) - tanggal) / HARI));

/* ---------- Tanda sudah dikunjungi hari ini ---------- */

export interface HariIniToko {
  uang: number; // uang diterima hari ini
  tagihan: number; // tagihan nota yang ditagih hari ini
  titip: number; // nilai barang yang dititip hari ini
  sisa: number; // sisa bayar pada nota yang ditagih / dibayar hari ini
  menolak?: boolean; // ditandai menolak dititipi, tanpa ada urusan nota hari itu
}

/**
 * Toko yang hari ini sudah dikunjungi. Dihitung dari nota (membatalkan di nota otomatis menghapus tandanya),
 * ditambah toko yang hari ini ditandai menolak dititipi.
 */
export function aktivitasHariIni(notas: Nota[], now = Date.now(), toko: { id?: number; menolak?: { waktu: number } }[] = []): Map<number, HariIniToko> {
  const awal = new Date(now).setHours(0, 0, 0, 0), akhir = akhirHariIni(now);
  const hari = (w: number | undefined) => w !== undefined && w >= awal && w <= akhir;
  const hasil = new Map<number, HariIniToko>();
  for (const n of notas) {
    const tagih = !n.saldoAwal && hari(n.ditagih);
    const uang = n.pembayaran.filter((p) => hari(p.waktu)).reduce((a, p) => a + p.jumlah, 0);
    const titip = !n.saldoAwal && hari(n.dibuat) ? nilaiTitip(n) : 0;
    if (!tagih && !uang && !titip) continue;
    const h = hasil.get(n.tokoId) ?? { uang: 0, tagihan: 0, titip: 0, sisa: 0 };
    hasil.set(n.tokoId, { uang: h.uang + uang, tagihan: h.tagihan + (tagih ? n.tagihan : 0), titip: h.titip + titip, sisa: h.sisa + (tagih || uang ? sisaNota(n) : 0) });
  }
  for (const t of toko) {
    if (t.id !== undefined && !hasil.has(t.id) && hari(t.menolak?.waktu)) hasil.set(t.id, { uang: 0, tagihan: 0, titip: 0, sisa: 0, menolak: true });
  }
  return hasil;
}

export type StatusKunjungan = 'belumBayar' | 'cicil' | 'lunas' | 'menolak';

/** Label toko yang sudah dikunjungi: tanpa uang = belum bayar; ada uang dan masih ada sisa = cicil; tanpa sisa = lunas. */
export const statusKunjungan = (h: HariIniToko): StatusKunjungan =>
  h.menolak ? 'menolak' : h.uang <= 0 ? 'belumBayar' : h.sisa > 0 ? 'cicil' : 'lunas';

/* ---------- Pemindahan data versi lama ---------- */

interface TokoLama { id?: number; piutang: number; jatuhTempo?: number; kunjunganTerakhir?: number; dibuat: number }
interface StokLama { tokoId: number; produkId: number; qty: number }
interface ProdukLama { id?: number; nama: string; harga: number }

/**
 * Versi lama menyimpan stok per toko dan saldo piutang tanpa nota. Dipindah menjadi:
 * - satu nota "belum ditagih" berisi barang yang ada di toko
 * - satu nota "piutang lama" (sudah ditagih, belum dibayar) bila ada piutang
 */
export function notaDariDataLama(toko: TokoLama[], stok: StokLama[], produk: ProdukLama[], nomor: (waktu: number) => string): Nota[] {
  const hasil: Nota[] = [];
  for (const t of toko) {
    const items: ItemNota[] = stok.filter((s) => s.tokoId === t.id && s.qty > 0).flatMap((s) => {
      const p = produk.find((x) => x.id === s.produkId);
      return p ? [{ produkId: s.produkId, nama: p.nama, harga: p.harga, titip: s.qty }] : [];
    });
    const waktu = t.kunjunganTerakhir ?? t.dibuat;
    if (items.length) hasil.push({ tokoId: t.id!, nomor: nomor(waktu), dibuat: waktu, items, status: 'titip', tagihan: 0, pembayaran: [] });
    if (t.piutang > 0) {
      hasil.push({
        tokoId: t.id!, nomor: nomor(waktu), dibuat: waktu, items: [], status: 'ditagih', ditagih: waktu,
        tagihan: t.piutang, pembayaran: [], jatuhTempo: t.jatuhTempo, saldoAwal: true, catatan: 'Piutang dari catatan sebelumnya',
      });
    }
  }
  return hasil;
}


/* ---------- Rencana kunjungan manual ---------- */

export interface Rencana { tanggal: number; catatan?: string } // tanggal = akhir hari

/** Jadwal toko = paling awal dari jadwal nota (tagih / sisa bayar) dan rencana kunjungan yang diisi sendiri. */
export function gabungJadwal(dariNota: number | undefined, rencana: Rencana | undefined): number | undefined {
  if (!rencana) return dariNota;
  return dariNota === undefined ? rencana.tanggal : Math.min(dariNota, rencana.tanggal);
}

/** Rencana yang tanggalnya sudah tiba dianggap terlaksana saat sales titip atau menagih di toko itu. Rencana untuk hari lain tetap. */
export const rencanaTerlaksana = (r: Rencana | undefined, waktu: number) => !!r && r.tanggal <= akhirHariIni(waktu);
