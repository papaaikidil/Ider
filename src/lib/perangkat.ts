import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export const native = () => Capacitor.isNativePlatform();

export interface Posisi { lat: number; lng: number; akurasi: number }

export async function ambilPosisi(timeout = 12000): Promise<Posisi> {
  if (native()) {
    const iz = await Geolocation.checkPermissions();
    if (iz.location !== 'granted') await Geolocation.requestPermissions();
  }
  const p = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout, maximumAge: 0 });
  return { lat: p.coords.latitude, lng: p.coords.longitude, akurasi: p.coords.accuracy };
}

/** Kecilkan foto agar hemat ruang: sisi terpanjang 1280 px, JPEG 0,75. */
async function kecilkan(src: Blob, maks = 1280): Promise<Blob> {
  const bmp = await createImageBitmap(src);
  const s = Math.min(1, maks / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s);
  c.height = Math.round(bmp.height * s);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Gagal memproses foto'))), 'image/jpeg', 0.75));
}

function pilihBerkas(accept: string, capture?: string): Promise<File | null> {
  return new Promise((res) => {
    const i = document.createElement('input');
    i.type = 'file';
    i.accept = accept;
    if (capture) i.setAttribute('capture', capture);
    i.onchange = () => res(i.files?.[0] ?? null);
    i.oncancel = () => res(null);
    i.click();
  });
}

/** Buka kamera, kembalikan foto. null kalau dibatalkan. */
/** Foto dari kamera (bawaan) atau dari galeri; dikecilkan sebelum disimpan. */
export async function ambilFoto(sumber: 'kamera' | 'galeri' = 'kamera'): Promise<Blob | null> {
  try {
    if (native()) {
      const f = await Camera.getPhoto({ quality: 75, resultType: CameraResultType.DataUrl, source: sumber === 'galeri' ? CameraSource.Photos : CameraSource.Camera, correctOrientation: true });
      if (!f.dataUrl) return null;
      return kecilkan(await (await fetch(f.dataUrl)).blob());
    }
    const file = await pilihBerkas('image/*', sumber === 'galeri' ? undefined : 'environment');
    return file ? kecilkan(file) : null;
  } catch (e) {
    if (e instanceof Error && /cancel/i.test(e.message)) return null;
    throw e;
  }
}

export function bukaBerkas(accept: string): Promise<File | null> {
  return pilihBerkas(accept);
}

const blobKeBase64 = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1]);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });

/** Bagikan berkas lewat lembar bagikan Android (WhatsApp, Drive, dll). Di web: bagikan atau unduh. */
export async function bagikanBerkas(blob: Blob, nama: string, judul: string, teks?: string): Promise<void> {
  if (native()) {
    const w = await Filesystem.writeFile({ path: nama, data: await blobKeBase64(blob), directory: Directory.Cache });
    await Share.share({ title: judul, text: teks, files: [w.uri], dialogTitle: judul });
    return;
  }
  const file = new File([blob], nama, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: judul, text: teks });
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nama;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
