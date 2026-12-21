import { useSyncExternalStore } from 'react';

export interface Settings {
  nama: string; // nama sales (untuk sapaan)
  usaha: string; // nama usaha di nota
  hp: string; // no. HP di nota
  siklus: number; // hari antar kunjungan
  accent: string;
  tileUrl: string; // dipakai bila penyedia = 'sendiri'
  tileAttribution: string;
  petaPenyedia: 'maptiler' | 'stadia' | 'sendiri' | '';
  petaKunci: string; // kunci API MapTiler / Stadia
  tema: 'sistem' | 'terang' | 'gelap';
  sudahSambut: boolean; // layar sambutan sudah dilewati
  aiUrl: string; // alamat Worker Cloudflare untuk transkrip & ringkasan
  aiToken: string;
  lastBackup?: number;
}

export const AKSEN = ['#1D4ED8', '#0F766E', '#7C3AED', '#C2410C'];

const DEFAULTS: Settings = {
  nama: '', usaha: '', hp: '', siklus: 14, accent: AKSEN[0],
  tileUrl: (import.meta.env.VITE_TILE_URL as string | undefined) ?? '',
  tileAttribution: (import.meta.env.VITE_TILE_ATTRIBUTION as string | undefined) ?? '',
  petaPenyedia: (import.meta.env.VITE_TILE_URL as string | undefined) ? 'sendiri' : '',
  petaKunci: '', tema: 'sistem', sudahSambut: false,
  aiUrl: (import.meta.env.VITE_AI_URL as string | undefined) ?? '',
  aiToken: '',
};
const KEY = 'ider.settings';
const subs = new Set<() => void>();

function baca(): Settings {
  try {
    return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>) };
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
