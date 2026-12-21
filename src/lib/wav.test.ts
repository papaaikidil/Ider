import { describe, expect, it } from 'vitest';
import { pcmKeWav } from './wav';

describe('wav', () => {
  it('kepala WAV benar dan sampel terpotong ke rentang 16-bit', async () => {
    const b = pcmKeWav(new Float32Array([0, 1, -1, 2]), 16000);
    const dv = new DataView(await b.arrayBuffer());
    const teks = (o: number) => String.fromCharCode(...[0, 1, 2, 3].map((i) => dv.getUint8(o + i)));
    expect([teks(0), teks(8), teks(12), teks(36)]).toEqual(['RIFF', 'WAVE', 'fmt ', 'data']);
    expect(dv.getUint32(24, true)).toBe(16000);
    expect(dv.getUint16(22, true)).toBe(1);
    expect(dv.getUint32(40, true)).toBe(8);
    expect([dv.getInt16(44, true), dv.getInt16(46, true), dv.getInt16(48, true), dv.getInt16(50, true)]).toEqual([0, 32767, -32768, 32767]);
    expect(b.type).toBe('audio/wav');
  });
});
