import { useSyncExternalStore } from 'react';

export interface Settings {
  nama: string; // nama sales (untuk sapaan)
  usaha: string; // nama usaha di nota
  hp: string; // no. HP di nota
  siklus: number; // hari antar kunjungan
  accent: string;
  tema: 'sistem' | 'terang' | 'gelap';
  sudahSambut: boolean; // layar sambutan sudah dilewati
  lastBackup?: number; // cadangan terakhir (manual atau Drive)
  driveTerhubung: boolean;
  driveEmail: string;
  driveFolderId?: string;
  driveTerakhir?: number;
}

export const AKSEN = ['#1D4ED8', '#0F766E', '#7C3AED', '#C2410C'];

const DEFAULTS: Settings = {
  nama: '', usaha: '', hp: '', siklus: 14, accent: AKSEN[0],
  tema: 'sistem', sudahSambut: false,
  driveTerhubung: false, driveEmail: '',
};
const KEY = 'ider.settings';
const subs = new Set<() => void>();

function baca(): Settings {
  try {
    const simpan = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
    const s = { ...DEFAULTS, ...simpan };
    return s;
  } catch {
    return { ...DEFAULTS };
  }
}
let cache = baca();

export const getSettings = () => cache;

export function setSettings(patch: Partial<Settings>) {
  cache = { ...cache, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    /* penyimpanan penuh atau diblokir: pengaturan tetap berlaku selama aplikasi terbuka */
  }
  subs.forEach((f) => f());
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (f) => { subs.add(f); return () => subs.delete(f); },
    () => cache,
  );
}
