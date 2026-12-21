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
  lastBackup?: number; // cadangan terakhir (manual atau Drive)
  driveClientId: string; // OAuth Client ID Google (jenis Web application)
  driveTerhubung: boolean;
  driveEmail: string;
  driveFolderId?: string;
  driveTerakhir?: number;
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
  driveClientId: (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? '',
  driveTerhubung: false, driveEmail: '',
};
const KEY = 'ider.settings';
const subs = new Set<() => void>();

function baca(): Settings {
  try {
    const simpan = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
    const s = { ...DEFAULTS, ...simpan };
    if (!s.driveClientId) s.driveClientId = DEFAULTS.driveClientId; // isian kosong ikut nilai bawaan dari build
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
