import { useSyncExternalStore } from 'react';
import * as P from './perekam';
import { prosesRekaman } from './ai';
import { getSettings } from './settings';

/** Status perekam berlaku di seluruh aplikasi: rekaman tetap jalan walau pindah layar. */
interface S { status: 'idle' | 'rekam' | 'jeda'; tokoId?: number; namaToko?: string; mulai: number; terkumpul: number; galat?: string }

let s: S = { status: 'idle', mulai: 0, terkumpul: 0 };
const subs = new Set<() => void>();
const set = (p: Partial<S>) => { s = { ...s, ...p }; subs.forEach((f) => f()); };

export const useRekam = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => s);

export const durasiMs = (x: S, now = Date.now()) => x.terkumpul + (x.status === 'rekam' ? now - x.mulai : 0);

export function format(ms: number): string {
  const d = Math.floor(ms / 1000);
  return `${String(Math.floor(d / 60)).padStart(2, '0')}:${String(d % 60).padStart(2, '0')}`;
}

export async function mulaiRekam(tokoId: number, namaToko: string) {
  if (s.status !== 'idle') return;
  try {
    await P.mulaiRekam();
    set({ status: 'rekam', tokoId, namaToko, mulai: Date.now(), terkumpul: 0, galat: undefined });
  } catch (e) {
    set({ galat: e instanceof Error ? e.message : 'Tidak bisa merekam' });
  }
}

export async function jedaRekam() {
  if (s.status === 'rekam') { await P.jedaRekam(false); set({ status: 'jeda', terkumpul: durasiMs(s) }); }
}
export async function lanjutRekam() {
  if (s.status === 'jeda') { await P.jedaRekam(true); set({ status: 'rekam', mulai: Date.now() }); }
}

export async function berhentiRekam(): Promise<number | undefined> {
  if (s.status === 'idle' || s.tokoId == null) return;
  const { tokoId, namaToko } = s;
  try {
    const id = await P.selesaiRekam(tokoId);
    set({ status: 'idle', tokoId: undefined, namaToko: undefined, terkumpul: 0 });
    if (getSettings().aiUrl) void prosesRekaman(id, namaToko ?? '');
    return id;
  } catch (e) {
    set({ status: 'idle', galat: e instanceof Error ? e.message : 'Gagal menyimpan rekaman' });
  }
}

export async function batalRekam() {
  await P.batalRekam();
  set({ status: 'idle', tokoId: undefined, namaToko: undefined, terkumpul: 0 });
}
export const hapusGalat = () => set({ galat: undefined });
