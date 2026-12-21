import { DAY } from './format';

export type Status = 'prospek' | 'lancar' | 'perhatian' | 'bermasalah';

export interface TokoStatusInput {
  kunjunganTerakhir?: number;
  piutang: number;
  jatuhTempo?: number;
  lakuTerakhir?: number; // 0..1
  returTerakhir?: number; // 0..1
}

const awalHari = (w: number) => new Date(w).setHours(0, 0, 0, 0);

/** Hari kalender sejak jatuh tempo: jatuh tempo Senin → Selasa telat 1 hari, Rabu telat 2 hari (jam berapa pun). */
export function telatHari(t: TokoStatusInput, now = Date.now()): number {
  if (t.piutang <= 0 || t.jatuhTempo == null || now <= t.jatuhTempo) return 0;
  return Math.max(1, Math.round((awalHari(now) - awalHari(t.jatuhTempo)) / DAY));
}

export function statusToko(t: TokoStatusInput, now = Date.now()): Status {
  if (!t.kunjunganTerakhir) return 'prospek';
  const telat = telatHari(t, now);
  if (telat > 14 || (t.returTerakhir ?? 0) >= 0.3) return 'bermasalah';
  if (telat >= 1 || (t.lakuTerakhir ?? 1) < 0.3) return 'perhatian';
  return 'lancar';
}

export const WARNA: Record<Status, string> = {
  lancar: '#16A34A', perhatian: '#EAB308', bermasalah: '#DC2626', prospek: '#94A3B8',
};

export function labelStatus(t: TokoStatusInput, now = Date.now()): { teks: string; bg: string; fg: string } {
  const s = statusToko(t, now);
  const telat = telatHari(t, now);
  if (s === 'prospek') return { teks: 'Prospek', bg: '#F1F5F9', fg: '#475569' };
  if (telat > 0) return { teks: `Telat ${telat} hari`, bg: s === 'bermasalah' ? '#FEE2E2' : '#FEF9C3', fg: s === 'bermasalah' ? '#991B1B' : '#854D0E' };
  if (s === 'bermasalah') return { teks: 'Retur tinggi', bg: '#FEE2E2', fg: '#991B1B' };
  if (s === 'perhatian') return { teks: 'Lambat laku', bg: '#FEF9C3', fg: '#854D0E' };
  return { teks: 'Lancar', bg: '#DCFCE7', fg: '#166534' };
}
