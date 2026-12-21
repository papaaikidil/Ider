import { describe, expect, it } from 'vitest';
import { amankanWarna, kontrasPutih, PALET } from './warna';

describe('warna', () => {
  it('semua palet terbaca dengan tulisan putih', () => {
    for (const p of PALET) expect(kontrasPutih(p.warna)).toBeGreaterThanOrEqual(4.5);
  });
  it('warna terang digelapkan sampai terbaca, warna gelap dibiarkan', () => {
    const kuning = amankanWarna('#FACC15');
    expect(kontrasPutih(kuning)).toBeGreaterThanOrEqual(4.5);
    expect(amankanWarna('#9F1239')).toBe('#9F1239');
    expect(amankanWarna('bukan')).toBe('#9F1239');
  });
});
