export const DAY = 86_400_000;

export function rp(n: number): string {
  return 'Rp ' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function angka(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Ringkas untuk kartu: Rp 14,6 jt */
export function rpJt(n: number): string {
  if (Math.abs(n) >= 1_000_000) return 'Rp ' + (n / 1_000_000).toFixed(1).replace('.', ',') + ' jt';
  return rp(n);
}

export function km(meter: number): string {
  return (meter / 1000).toFixed(1).replace('.', ',') + ' km';
}

const tgl = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long' });
const tglPendek = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' });
const tglLengkap = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });

export const hariPanjang = (t: number) => tgl.format(t);
export const hariPendek = (t: number) => tglPendek.format(t);
export function waktuLengkap(t: number): string {
  return `${tglLengkap.format(t)} · ${jam(t)}`;
}
export function jam(t: number): string {
  const d = new Date(t);
  return `${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')}`;
}
export function sapaan(t = Date.now()): string {
  const h = new Date(t).getHours();
  if (h < 11) return 'Selamat pagi';
  if (h < 15) return 'Selamat siang';
  if (h < 18) return 'Selamat sore';
  return 'Selamat malam';
}
export function akhirHari(t = Date.now()): number {
  const d = new Date(t);
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}
export function nomorNota(t: number, urut: number): string {
  const d = new Date(t);
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return `IDR-${ymd}-${String(urut).padStart(3, '0')}`;
}
/** 08xx / +62xx / 62xx → 62xx (untuk wa.me) */
export function nomorWa(hp: string): string {
  const d = hp.replace(/\D/g, '');
  if (d.startsWith('62')) return d;
  if (d.startsWith('0')) return '62' + d.slice(1);
  return d;
}
export function jarakMeter(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000;
  const rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
