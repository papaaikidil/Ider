/** Susun berkas WAV PCM 16-bit mono dari sampel -1..1. */
export function pcmKeWav(sampel: Float32Array, laju: number): Blob {
  const dv = new DataView(new ArrayBuffer(44 + sampel.length * 2));
  const tulis = (o: number, s: string) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  tulis(0, 'RIFF'); dv.setUint32(4, 36 + sampel.length * 2, true); tulis(8, 'WAVE');
  tulis(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, laju, true); dv.setUint32(28, laju * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
  tulis(36, 'data'); dv.setUint32(40, sampel.length * 2, true);
  for (let i = 0; i < sampel.length; i++) {
    const v = Math.max(-1, Math.min(1, sampel[i]));
    dv.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
  }
  return new Blob([dv.buffer], { type: 'audio/wav' });
}

/** Ubah rekaman browser (mis. WebM) jadi WAV 16 kHz mono, format yang pasti diterima Gemini. */
export async function keWav(blob: Blob, laju = 16000): Promise<Blob> {
  const K = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new K();
  let suara: AudioBuffer;
  try { suara = await ctx.decodeAudioData(await blob.arrayBuffer()); } finally { void ctx.close(); }
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(suara.duration * laju)), laju);
  const src = off.createBufferSource();
  src.buffer = suara;
  src.connect(off.destination); // stereo otomatis digabung jadi mono
  src.start();
  return pcmKeWav((await off.startRendering()).getChannelData(0), laju);
}
