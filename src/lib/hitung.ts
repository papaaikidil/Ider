export interface ItemHitung {
  produkId: number;
  nama: string;
  harga: number;
  lalu: number; // titipan kunjungan lalu
  ditemukan: number; // ditemukan di toko (termasuk yang rusak)
  rusak: number; // rusak / kedaluwarsa, ditarik, tidak ditagih
  titip?: number; // titip baru bila diatur sendiri (dipakai saat isiUlang = false)
}

/** Jumlah titip baru satu produk: sama dengan yang laku, atau angka yang diatur sendiri. */
export const titipBaru = (i: ItemHitung, isiUlang: boolean) => (isiUlang ? hitungItem(i).laku : Math.max(0, i.titip ?? 0));

export function hitungItem(i: ItemHitung) {
  const over = i.ditemukan > i.lalu;
  const laku = over ? 0 : i.lalu - i.ditemukan;
  return { over, laku, subtotal: laku * i.harga, sisaBaik: Math.max(0, i.ditemukan - i.rusak) };
}

export function hitungKunjungan(items: ItemHitung[], isiUlang: boolean) {
  let tagihan = 0, totalLaku = 0, totalRusak = 0, totalLalu = 0, sisaBaikQty = 0, sisaBaikNilai = 0, titipBaruQty = 0, titipBaruNilai = 0;
  let adaLebih = false;
  for (const it of items) {
    const h = hitungItem(it);
    adaLebih ||= h.over;
    tagihan += h.subtotal;
    totalLaku += h.laku;
    totalRusak += it.rusak;
    totalLalu += it.lalu;
    sisaBaikQty += h.sisaBaik;
    sisaBaikNilai += h.sisaBaik * it.harga;
    const tb = titipBaru(it, isiUlang);
    titipBaruQty += tb;
    titipBaruNilai += tb * it.harga;
  }
  return {
    tagihan, totalLaku, totalRusak, totalLalu, adaLebih,
    sisaBaikQty, sisaBaikNilai, titipBaruQty, titipBaruNilai,
    stokSesudahQty: sisaBaikQty + titipBaruQty,
    stokSesudahNilai: sisaBaikNilai + titipBaruNilai,
  };
}

export type ModeBayar = 'lunas' | 'sebagian' | 'belum';

export function hitungBayar(total: number, mode: ModeBayar, sebagian: number) {
  const dibayar = mode === 'lunas' ? total : mode === 'belum' ? 0 : Math.max(0, Math.min(sebagian, total));
  return { dibayar, sisa: total - dibayar };
}
