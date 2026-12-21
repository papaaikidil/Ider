import { useSyncExternalStore } from 'react';
import { db } from './db';

/**
 * Rekaman dan catatan dari tombol + dibuat tanpa toko (tokoId 0), lalu sales memilih tokonya.
 * Store ini menyimpan item mana yang sedang dipilihkan tokonya.
 */
export type JenisItem = 'rekaman' | 'catatan';
export interface Menunggu { jenis: JenisItem; id: number }

let m: Menunggu | undefined;
const subs = new Set<() => void>();
const set = (v: Menunggu | undefined) => { m = v; subs.forEach((f) => f()); };

export const useMenunggu = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => m);
export const bukaPilihToko = (jenis: JenisItem, id: number) => set({ jenis, id });
export const tutupPilihToko = () => set(undefined);

export async function masukkanKeToko(x: Menunggu, tokoId: number) {
  if (x.jenis === 'rekaman') await db.rekaman.update(x.id, { tokoId });
  else await db.catatan.update(x.id, { tokoId });
  set(undefined);
}

export async function buangItem(x: Menunggu) {
  if (x.jenis === 'rekaman') await db.rekaman.delete(x.id);
  else await db.catatan.delete(x.id);
  set(undefined);
}
