import { useEffect, useRef, type PointerEvent as RPointerEvent } from 'react';

/*
 * Tombol kembali bertingkat: jendela/menu/mode ubah yang sedang terbuka didaftarkan di sini.
 * Tombol kembali (Android, atau gestur/tombol kembali browser) menutup yang paling atas dulu,
 * baru setelah tidak ada yang terbuka, mundur satu layar.
 */
const terbuka: { tutup: () => void }[] = [];

export function useKembaliMenutup(aktif: boolean, tutup: () => void) {
  const ref = useRef(tutup);
  ref.current = tutup;
  useEffect(() => {
    if (!aktif) return;
    const e = { tutup: () => ref.current() };
    terbuka.push(e);
    return () => { const i = terbuka.indexOf(e); if (i >= 0) terbuka.splice(i, 1); };
  }, [aktif]);
}

/** Tutup jendela paling atas. true bila ada yang ditutup. */
export function tutupYangTeratas(): boolean {
  const e = terbuka.pop();
  if (!e) return false;
  e.tutup();
  return true;
}

/**
 * Geser ke bawah untuk menutup lembar (bottom sheet). `ref` dipasang di lembar yang bergerak,
 * `pegangan` di bagian atas lembar yang bisa dipegang (garis abu-abu / judul).
 */
export function useGeserTutup<T extends HTMLElement>(tutup: () => void) {
  const ref = useRef<T | null>(null);
  const awal = useRef<{ y: number; t: number } | null>(null);
  const turun = (e: RPointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    awal.current = { y: e.clientY, t: performance.now() };
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* abaikan */ }
    if (ref.current) ref.current.style.transition = 'none';
  };
  const gerak = (e: RPointerEvent) => {
    const a = awal.current;
    if (!a || !ref.current) return;
    const dy = Math.max(0, e.clientY - a.y);
    ref.current.style.transform = dy ? `translateY(${dy}px)` : '';
  };
  const lepas = (e: RPointerEvent) => {
    const a = awal.current;
    awal.current = null;
    const s = ref.current;
    if (!a || !s) return;
    const dy = e.clientY - a.y;
    const laju = dy / Math.max(1, performance.now() - a.t);
    s.style.transition = 'transform 180ms ease-out';
    if (dy > 90 || (dy > 30 && laju > 0.5)) { s.style.transform = 'translateY(100%)'; setTimeout(tutup, 160); }
    else s.style.transform = '';
  };
  return { ref, pegangan: { onPointerDown: turun, onPointerMove: gerak, onPointerUp: lepas, onPointerCancel: lepas, style: { touchAction: 'none' as const } } };
}
