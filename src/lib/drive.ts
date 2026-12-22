import { useSyncExternalStore } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { db, ekspor, impor, saatDataBerubah } from './db';
import { getSettings, setSettings } from './settings';
import { GOOGLE_CLIENT_ID } from '../config';

/*
 * Cadangan otomatis ke Google Drive milik sales sendiri (versi web).
 * - Izin "drive.file": aplikasi hanya bisa melihat berkas yang ia buat sendiri, bukan isi Drive lainnya.
 * - Satu berkas per hari di folder "Ider cadangan"; 14 berkas terakhir disimpan.
 * - Token Google berlaku ±1 jam. Selama token berlaku, setiap perubahan data diunggah diam-diam.
 *   Setelah habis, token diperbarui saat sales menekan tombol simpan (jendela Google muncul sekejap),
 *   atau lewat tombol di Beranda/Akun. Browser tidak mengizinkan jendela Google dibuka tanpa ketukan.
 * - Di APK (WebView) Google melarang masuk akun lewat jendela web, jadi APK memakai izin bawaan Android
 *   (plugin MasukDrive, AuthorizationClient Google Play services): izin diminta sekali, sesudahnya token
 *   diperbarui diam-diam tanpa jendela, sehingga cadangan benar-benar otomatis.
 */

const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const NAMA_FOLDER = 'Ider cadangan';
const AWALAN = 'ider-cadangan-';
const SIMPAN_BERKAS = 14;
const KUNCI_TOKEN = 'ider.driveToken';
const KUNCI_TERTUNDA = 'ider.driveTertunda';
const KUNCI_LAMPIRAN = 'ider.driveLampiran'; // { "foto-3": idBerkas, "rekaman-7": idBerkas }

const bacaLampiran = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(KUNCI_LAMPIRAN) ?? '{}') as Record<string, string>; } catch { return {}; } };
const simpanLampiran = (m: Record<string, string>) => localStorage.setItem(KUNCI_LAMPIRAN, JSON.stringify(m));
/** Lampiran berubah (mis. foto toko diganti): cadangan berikutnya mengunggah berkas yang baru. */
export function lupakanLampiran(kunci: string) { const m = bacaLampiran(); if (kunci in m) { delete m[kunci]; simpanLampiran(m); } }
const API = 'https://www.googleapis.com';

interface PluginMasukDrive { token(o: { interaktif: boolean }): Promise<{ accessToken: string }> }
const MasukDrive = registerPlugin<PluginMasukDrive>('MasukDrive');
const asli = () => Capacitor.isNativePlatform();

export const driveBisa = () => true;
export const driveTersedia = () => asli() || !!GOOGLE_CLIENT_ID;

/* ---------- Status untuk tampilan ---------- */
interface S { siap: boolean; sibuk: boolean; pesan: string; tertunda: boolean }
let s: S = { siap: false, sibuk: false, pesan: '', tertunda: localStorage.getItem(KUNCI_TERTUNDA) === '1' };
const subs = new Set<() => void>();
const set = (p: Partial<S>) => { s = { ...s, ...p }; subs.forEach((f) => f()); };
export const useDrive = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => s);
const tandaiTertunda = (v: boolean) => { localStorage.setItem(KUNCI_TERTUNDA, v ? '1' : '0'); set({ tertunda: v }); };

/* ---------- Google Identity Services ---------- */
interface RespToken { access_token?: string; expires_in?: number; error?: string; error_description?: string }
interface KlienToken { requestAccessToken(o?: { prompt?: string; hint?: string }): void }
interface Gis {
  accounts: { oauth2: {
    initTokenClient(c: { client_id: string; scope: string; callback: (r: RespToken) => void; error_callback?: (e: { type: string }) => void }): KlienToken;
    revoke(t: string, cb?: () => void): void;
  } };
}
const gis = () => (window as unknown as { google?: Gis }).google;

let muat: Promise<void> | null = null;
let klien: { id: string; k: KlienToken } | null = null;
let menunggu: { res: (t: string) => void; rej: (e: Error) => void }[] = [];

function muatSkrip(): Promise<void> {
  if (gis()?.accounts?.oauth2) return Promise.resolve();
  muat ??= new Promise<void>((res, rej) => {
    const el = document.createElement('script');
    el.src = 'https://accounts.google.com/gsi/client';
    el.async = true;
    el.onload = () => res();
    el.onerror = () => { muat = null; rej(new Error('Tidak bisa memuat layanan Google. Periksa internet.')); };
    document.head.appendChild(el);
  });
  return muat;
}

/** Siapkan Google lebih awal, supaya permintaan token bisa langsung saat tombol diketuk. */
export async function siapkanDrive(): Promise<void> {
  if (asli()) { set({ siap: true }); return; }
  const id = GOOGLE_CLIENT_ID;
  if (!id) return;
  try {
    await muatSkrip();
    if (klien?.id !== id) {
      klien = {
        id,
        k: gis()!.accounts.oauth2.initTokenClient({
          client_id: id,
          scope: SCOPE,
          callback: (r) => {
            const w = menunggu; menunggu = [];
            if (r.error || !r.access_token) { w.forEach((x) => x.rej(new Error(pesanGoogle(r.error ?? '')))); return; }
            simpanToken(r.access_token, r.expires_in ?? 3600);
            w.forEach((x) => x.res(r.access_token!));
          },
          error_callback: (e) => { const w = menunggu; menunggu = []; w.forEach((x) => x.rej(new Error(pesanGoogle(e.type)))); },
        }),
      };
    }
    set({ siap: true });
  } catch (e) {
    set({ siap: false, pesan: e instanceof Error ? e.message : 'Google tidak siap' });
  }
}

function pesanGoogle(kode: string): string {
  if (/popup_closed|access_denied/.test(kode)) return 'Masuk Google dibatalkan.';
  if (/popup_failed/.test(kode)) return 'Jendela Google diblokir browser. Izinkan pop-up untuk situs ini.';
  if (/origin|redirect|invalid_client|unauthorized_client/.test(kode)) return 'Client ID Google belum cocok dengan alamat aplikasi ini. Cek langkah di README.';
  return `Google menolak (${kode || 'tanpa keterangan'}).`;
}

function tokenBerlaku(): string | undefined {
  try {
    const x = JSON.parse(localStorage.getItem(KUNCI_TOKEN) ?? 'null') as { t: string; exp: number } | null;
    return x && x.exp - 60_000 > Date.now() ? x.t : undefined;
  } catch { return undefined; }
}
const buangToken = () => localStorage.removeItem(KUNCI_TOKEN);
const simpanToken = (t: string, detik: number) => localStorage.setItem(KUNCI_TOKEN, JSON.stringify({ t, exp: Date.now() + detik * 1000 }));

function pesanAsli(e: unknown): string {
  const kode = (e as { code?: string })?.code ?? '';
  const isi = e instanceof Error ? e.message : '';
  if (kode === 'DIBATALKAN' || kode === 'PERLU_IZIN' || kode === 'GOOGLE_16' || kode === 'GOOGLE_12501') return 'Masuk Google dibatalkan.';
  if (kode === 'GOOGLE_10' || /DEVELOPER_ERROR|10:/.test(isi)) return 'Aplikasi ini belum didaftarkan di Google Cloud (klien Android: id.ider.app + SHA-1). Lihat panduan di README.';
  if (kode === 'GOOGLE_7') return 'Tidak ada internet. Coba lagi.';
  return `Google menolak${isi ? ` (${isi})` : ''}.`;
}

/** APK: token diperbarui diam-diam (tanpa jendela). Bila izin belum pernah diberikan atau dicabut, hasilnya kosong. */
async function tokenDiam(): Promise<string | undefined> {
  if (!asli()) return undefined;
  try {
    const r = await MasukDrive.token({ interaktif: false });
    simpanToken(r.accessToken, 50 * 60); // token Google berlaku ±1 jam; diperbarui lebih awal
    return r.accessToken;
  } catch { return undefined; }
}

/** Harus dipanggil langsung dari ketukan (tanpa await sebelumnya), karena membuka jendela Google. */
function mintaToken(prompt: '' | 'consent'): Promise<string> {
  if (asli()) {
    return MasukDrive.token({ interaktif: true }).then(
      (r) => { simpanToken(r.accessToken, 50 * 60); return r.accessToken; },
      (e: unknown) => { throw new Error(pesanAsli(e)); },
    );
  }
  if (!klien) return Promise.reject(new Error('Google belum siap. Tunggu sebentar lalu coba lagi.'));
  const p = new Promise<string>((res, rej) => menunggu.push({ res, rej }));
  const hint = getSettings().driveEmail || undefined;
  klien.k.requestAccessToken({ prompt, hint });
  return p;
}

/**
 * Dipanggil di awal ketukan tombol simpan. Kalau Drive terhubung dan tokennya habis,
 * minta token baru selagi masih dalam ketukan; unggahan menyusul setelah data tersimpan.
 */
export function segarkanTokenDrive(): void {
  const st = getSettings();
  if (!st.driveTerhubung || tokenBerlaku()) return;
  if (asli()) { void tokenDiam().then((t) => { if (t) jadwalkan(3000); }); return; }
  if (!klien) return;
  mintaToken('').then(() => jadwalkan(3000), () => { /* dibatalkan: tetap tertunda */ });
}

/* ---------- API Drive ---------- */
class TokenHabis extends Error {}

async function api(token: string, url: string, init: RequestInit = {}): Promise<Response> {
  const r = await fetch(url.startsWith('http') ? url : API + url, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init.headers ?? {}) } });
  if (r.status === 401) { buangToken(); throw new TokenHabis('Izin Google habis'); }
  if (!r.ok) {
    let isi = '';
    try { isi = ((await r.json()) as { error?: { message?: string } }).error?.message ?? ''; } catch { /* bukan JSON */ }
    throw new Error(`Drive menolak (${r.status}) ${isi}`.trim());
  }
  return r;
}
const q = (s: string) => encodeURIComponent(s);

async function folderCadangan(token: string): Promise<string> {
  const id = getSettings().driveFolderId;
  if (id) {
    try {
      const f = (await (await api(token, `/drive/v3/files/${id}?fields=id,trashed`)).json()) as { trashed?: boolean };
      if (!f.trashed) return id;
    } catch (e) { if (e instanceof TokenHabis) throw e; /* folder dihapus: buat lagi */ }
  }
  const cari = (await (await api(token, `/drive/v3/files?fields=files(id)&q=${q(`name='${NAMA_FOLDER}' and mimeType='application/vnd.google-apps.folder' and trashed=false`)}`)).json()) as { files: { id: string }[] };
  let baru = cari.files[0]?.id;
  if (!baru) {
    const r = await api(token, '/drive/v3/files?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: NAMA_FOLDER, mimeType: 'application/vnd.google-apps.folder' }) });
    baru = ((await r.json()) as { id: string }).id;
  }
  if (baru !== id) simpanLampiran({}); // folder baru: foto dan rekaman perlu diunggah ulang
  setSettings({ driveFolderId: baru });
  return baru;
}

const tanggalLokal = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Unggah satu berkas baru ke folder cadangan, kembalikan id berkasnya. */
async function unggahBerkas(token: string, folder: string, nama: string, isi: Blob, mime: string): Promise<string> {
  const awal = await api(token, `${API}/upload/drive/v3/files?uploadType=resumable&fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': mime },
    body: JSON.stringify({ name: nama, parents: [folder], mimeType: mime }),
  });
  const lokasi = awal.headers.get('Location');
  if (!lokasi) throw new Error('Drive tidak memberi alamat unggahan');
  const r = await fetch(lokasi, { method: 'PUT', headers: { 'Content-Type': mime }, body: isi });
  if (r.status === 401) { buangToken(); throw new TokenHabis('Izin Google habis'); }
  if (!r.ok) throw new Error(`Unggah ${nama} gagal (${r.status})`);
  return ((await r.json()) as { id: string }).id;
}

/** Foto toko dan rekaman diunggah sekali saja, sebagai berkas terpisah. */
async function unggahLampiran(token: string, folder: string): Promise<Record<string, string>> {
  const peta = bacaLampiran();
  for (const t of await db.toko.toArray()) {
    const k = `foto-${t.id}`;
    if (!t.foto || peta[k]) continue;
    peta[k] = await unggahBerkas(token, folder, `foto-toko-${t.id}.jpg`, t.foto, t.foto.type || 'image/jpeg');
    simpanLampiran(peta);
  }
  for (const r of await db.rekaman.toArray()) {
    const k = `rekaman-${r.id}`;
    if (peta[k]) continue;
    const ext = r.mime.includes('webm') ? 'webm' : r.mime.includes('aac') ? 'aac' : 'm4a';
    peta[k] = await unggahBerkas(token, folder, `rekaman-${r.id}-${tanggalLokal(new Date(r.waktu))}.${ext}`, r.audio, r.mime.split(';')[0] || 'audio/mp4');
    simpanLampiran(peta);
  }
  return peta;
}

async function unggah(token: string, akhiran = ''): Promise<void> {
  const folder = await folderCadangan(token);
  const lampiran = await unggahLampiran(token, folder);
  const nama = `${AWALAN}${tanggalLokal()}${akhiran}.json`;
  const ada = (await (await api(token, `/drive/v3/files?fields=files(id)&q=${q(`name='${nama}' and '${folder}' in parents and trashed=false`)}`)).json()) as { files: { id: string }[] };
  const id = ada.files[0]?.id;
  const isi = new Blob([await ekspor(lampiran)], { type: 'application/json' });

  // Unggahan bertahap (resumable): aman untuk berkas besar karena foto dan rekaman ikut.
  const awal = await api(token, id ? `${API}/upload/drive/v3/files/${id}?uploadType=resumable` : `${API}/upload/drive/v3/files?uploadType=resumable`, {
    method: id ? 'PATCH' : 'POST',
    headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'application/json' },
    body: JSON.stringify(id ? {} : { name: nama, parents: [folder], mimeType: 'application/json' }),
  });
  const lokasi = awal.headers.get('Location');
  if (lokasi) {
    const r = await fetch(lokasi, { method: 'PUT', body: isi });
    if (r.status === 401) { buangToken(); throw new TokenHabis('Izin Google habis'); }
    if (!r.ok) throw new Error(`Unggah gagal (${r.status})`);
  } else {
    // Cadangan bila alamat unggahan tidak terbaca: unggah sekali jalan (batas 5 MB).
    const batas = 'ider' + Date.now();
    const meta = JSON.stringify(id ? {} : { name: nama, parents: [folder], mimeType: 'application/json' });
    const tubuh = new Blob([`--${batas}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${batas}\r\nContent-Type: application/json\r\n\r\n`, isi, `\r\n--${batas}--`]);
    await api(token, id ? `${API}/upload/drive/v3/files/${id}?uploadType=multipart` : `${API}/upload/drive/v3/files?uploadType=multipart`, {
      method: id ? 'PATCH' : 'POST', headers: { 'Content-Type': `multipart/related; boundary=${batas}` }, body: tubuh,
    });
  }

  // Simpan 14 hari terakhir saja.
  const semua = (await (await api(token, `/drive/v3/files?pageSize=100&orderBy=name desc&fields=files(id,name)&q=${q(`'${folder}' in parents and name contains '${AWALAN}' and trashed=false`)}`)).json()) as { files: { id: string; name: string }[] };
  const lama = semua.files.filter((f) => f.name.startsWith(AWALAN)).slice(SIMPAN_BERKAS);
  for (const f of lama) await api(token, `/drive/v3/files/${f.id}`, { method: 'DELETE' }).catch(() => undefined);

  const now = Date.now();
  setSettings({ driveTerakhir: now, lastBackup: now });
}

/* ---------- Penjadwal ---------- */
let pengatur: ReturnType<typeof setTimeout> | undefined;
let sedang = false;

function jadwalkan(ms: number) {
  clearTimeout(pengatur);
  pengatur = setTimeout(() => void unggahDiam(), ms);
}

async function unggahDiam(): Promise<void> {
  if (sedang || !getSettings().driveTerhubung || !s.tertunda) return;
  const token = tokenBerlaku() ?? (await tokenDiam()); // APK: diperbarui diam-diam; web: menunggu ketukan
  if (!token || sedang) return;
  sedang = true;
  set({ sibuk: true, pesan: '' });
  tandaiTertunda(false);
  try {
    await unggah(token);
  } catch (e) {
    tandaiTertunda(true);
    if (!(e instanceof TokenHabis)) set({ pesan: e instanceof Error ? e.message : 'Cadangan gagal' });
    else if (asli()) jadwalkan(5000); // token ditolak: ambil token baru diam-diam lalu coba lagi
  } finally {
    sedang = false;
    set({ sibuk: false });
  }
}

if (driveBisa()) {
  saatDataBerubah(() => {
    if (!getSettings().driveTerhubung) return;
    tandaiTertunda(true);
    jadwalkan(15_000);
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && s.tertunda) void unggahDiam(); });
}

/** Dipanggil sekali saat aplikasi dibuka. */
export function mulaiDrive() {
  if (!getSettings().driveTerhubung) return;
  void siapkanDrive().then(() => { if (s.tertunda) jadwalkan(2000); });
}

/* ---------- Tindakan dari tombol (harus dari ketukan) ---------- */
async function denganToken<T>(kerja: (t: string) => Promise<T>, prompt: '' | 'consent' = ''): Promise<T> {
  let ada = tokenBerlaku();
  if (!ada && asli()) ada = await tokenDiam(); // web: jangan ada await sebelum mintaToken (jendela Google butuh ketukan)
  const t = ada ?? (await mintaToken(prompt));
  try {
    return await kerja(t);
  } catch (e) {
    if (e instanceof TokenHabis && ada) return kerja(await mintaToken(''));
    throw e;
  }
}

async function jalankan<T>(kerja: () => Promise<T>): Promise<T | undefined> {
  set({ sibuk: true, pesan: '' });
  try { return await kerja(); } catch (e) { set({ pesan: e instanceof Error ? e.message : 'Gagal' }); return undefined; } finally { set({ sibuk: false }); }
}

export function hubungkanDrive() {
  // token diminta lebih dulu supaya jendela Google tidak diblokir
  const p = mintaToken('consent');
  return jalankan(async () => {
    const t = await p;
    const r = (await (await api(t, '/drive/v3/about?fields=user(emailAddress)')).json()) as { user?: { emailAddress?: string } };
    setSettings({ driveTerhubung: true, driveEmail: r.user?.emailAddress ?? '' });
    tandaiTertunda(false);
    await unggah(t);
  });
}

export function cadangkanKeDriveSekarang() {
  return jalankan(async () => {
    tandaiTertunda(false);
    try { await denganToken(unggah); } catch (e) { tandaiTertunda(true); throw e; }
  });
}

export interface BerkasCadangan { id: string; name: string; modifiedTime: string; size?: string }

export function daftarCadanganDrive() {
  return jalankan(() => denganToken(async (t) => {
    const folder = await folderCadangan(t);
    const r = (await (await api(t, `/drive/v3/files?pageSize=30&orderBy=name desc&fields=files(id,name,modifiedTime,size)&q=${q(`'${folder}' in parents and name contains '${AWALAN}' and trashed=false`)}`)).json()) as { files: BerkasCadangan[] };
    return r.files.filter((f) => f.name.startsWith(AWALAN));
  }));
}

export function pulihkanDariDrive(id: string) {
  return jalankan(() => denganToken(async (t) => {
    const teks = await (await api(t, `/drive/v3/files/${id}?alt=media`)).text();
    if (!teks.includes('"app":"ider"')) throw new Error('Berkas ini bukan cadangan Ider');
    // Simpan dulu keadaan sekarang, supaya salah pilih cadangan masih bisa dibatalkan.
    await unggah(t, `-sebelum-pulih-${String(new Date().getHours()).padStart(2, '0')}${String(new Date().getMinutes()).padStart(2, '0')}`);
    await impor(teks, async (idBerkas) => (await api(t, `/drive/v3/files/${idBerkas}?alt=media`)).blob());
    // Catat ulang berkas foto/rekaman yang sudah ada di Drive, supaya tidak diunggah lagi.
    const d = JSON.parse(teks) as { toko?: { id: number; fotoDrive?: string }[]; rekaman?: { id: number; audioDrive?: string }[] };
    const peta: Record<string, string> = {};
    d.toko?.forEach((x) => { if (x.fotoDrive) peta[`foto-${x.id}`] = x.fotoDrive; });
    d.rekaman?.forEach((x) => { if (x.audioDrive) peta[`rekaman-${x.id}`] = x.audioDrive; });
    simpanLampiran(peta);
    tandaiTertunda(false);
    return true;
  }));
}

export function putuskanDrive() {
  const t = tokenBerlaku();
  if (t && asli()) void fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(t)}`, { method: 'POST' }).catch(() => undefined);
  else if (t) try { gis()?.accounts.oauth2.revoke(t); } catch { /* abaikan */ }
  buangToken();
  tandaiTertunda(false);
  simpanLampiran({});
  setSettings({ driveTerhubung: false, driveEmail: '', driveFolderId: undefined });
  set({ pesan: '' });
}
