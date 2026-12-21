import { useSyncExternalStore } from 'react';
import * as P from './perekam';
import { db } from './db';

/**
 * Status perekam untuk seluruh aplikasi. Rekaman dimulai dari tombol + tanpa memilih toko;
 * setelah selesai, rekaman disimpan dulu tanpa toko (tokoId 0) lalu sales memilih tokonya.
 */
interface S {
  status: 'idle' | 'rekam' | 'jeda';
  mulai: number; // waktu bagian rekaman terakhir dimulai
  terkumpul: number; // durasi sebelum jeda terakhir
  galat?: string;
  menunggu?: number; // id rekaman yang sedang dipilihkan tokonya
}

let s: S = { status: 'idle', mulai: 0, terkumpul: 0 };
const subs = new Set<() => void>();
const set = (p: Partial<S>) => { s = { ...s, ...p }; subs.forEach((f) => f()); };

export const useRekam = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => s);

export const durasiMs = (x: S, now = Date.now()) => x.terkumpul + (x.status === 'rekam' ? now - x.mulai : 0);

export function format(ms: number): string {
  const d = Math.floor(ms / 1000);
  const j = Math.floor(d / 3600);
  const mm = String(Math.floor((d % 3600) / 60)).padStart(2, '0');
  const dd = String(d % 60).padStart(2, '0');
  return j ? `${j}:${mm}:${dd}` : `${mm}:${dd}`;
}

export async function mulaiRekam() {
  if (s.status !== 'idle') return;
  set({ galat: undefined });
  try {
    await P.mulaiRekam();
    set({ status: 'rekam', mulai: Date.now(), terkumpul: 0 });
  } catch (e) {
    set({ galat: e instanceof Error ? e.message : 'Tidak bisa merekam' });
  }
}

export async function jedaRekam() {
  if (s.status !== 'rekam') return;
  await P.jedaRekam(false);
  set({ status: 'jeda', terkumpul: durasiMs(s) });
}
export async function lanjutRekam() {
  if (s.status !== 'jeda') return;
  await P.jedaRekam(true);
  set({ status: 'rekam', mulai: Date.now() });
}

/** Selesai merekam: simpan tanpa toko, lalu buka pemilih toko. */
export async function berhentiRekam(): Promise<void> {
  if (s.status === 'idle') return;
  const kira = durasiMs(s);
  try {
    const h = await P.selesaiRekam();
    const dur = h.durasiMs ?? kira;
    const id = await db.rekaman.add({ tokoId: 0, waktu: Date.now() - dur, durasiMs: dur, mime: h.mime, audio: h.audio, status: 'baru' });
    set({ status: 'idle', terkumpul: 0, menunggu: id });
  } catch (e) {
    set({ status: 'idle', terkumpul: 0, galat: e instanceof Error ? e.message : 'Gagal menyimpan rekaman' });
  }
}

export async function batalRekam() {
  await P.batalRekam();
  set({ status: 'idle', terkumpul: 0 });
}

export const bukaPilihToko = (rekamanId: number) => set({ menunggu: rekamanId });
export const tutupPilihToko = () => set({ menunggu: undefined });
export async function masukkanKeToko(rekamanId: number, tokoId: number) {
  await db.rekaman.update(rekamanId, { tokoId });
  set({ menunggu: undefined });
}
export const hapusGalat = () => set({ galat: undefined });

/** APK: bila layanan perekam masih jalan (mis. tampilan dimuat ulang), sambungkan lagi statusnya. */
export async function pulihkanStatusRekam() {
  const st = await P.statusAsli();
  if (!st?.merekam || s.status !== 'idle') return;
  set(st.dijeda ? { status: 'jeda', terkumpul: st.durasiMs } : { status: 'rekam', mulai: Date.now() - st.durasiMs, terkumpul: 0 });
}
