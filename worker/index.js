// Server kecil untuk Ider: rekaman suara → transkrip (Whisper) → ringkasan (Claude).
// Pasang dengan: cd worker && npx wrangler deploy
// Rahasia yang harus diisi: npx wrangler secret put IDER_TOKEN ; npx wrangler secret put ANTHROPIC_API_KEY

const MAKS_BYTE = 20 * 1024 * 1024;

const cors = (origin) => ({
  'Access-Control-Allow-Origin': origin || '*',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Toko',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
});
const json = (obj, status, h) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', ...h } });

function base64(buf) {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export default {
  async fetch(req, env) {
    const h = cors(req.headers.get('Origin'));
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    const url = new URL(req.url);
    if (req.method !== 'POST' || url.pathname !== '/proses') return json({ galat: 'Tidak ditemukan' }, 404, h);
    if (!env.IDER_TOKEN || req.headers.get('Authorization') !== `Bearer ${env.IDER_TOKEN}`) return json({ galat: 'Tidak diizinkan' }, 401, h);

    const audio = await req.arrayBuffer();
    if (audio.byteLength === 0) return json({ galat: 'Rekaman kosong' }, 400, h);
    if (audio.byteLength > MAKS_BYTE) return json({ galat: 'Rekaman terlalu besar (maks 20 MB)' }, 413, h);
    const toko = decodeURIComponent(req.headers.get('X-Toko') || '').slice(0, 80);

    // 1. Suara → teks
    const stt = await env.AI.run('@cf/openai/whisper-large-v3-turbo', { audio: base64(audio), language: 'id' });
    const transkrip = (stt.text || '').trim();
    if (!transkrip) return json({ transkrip: '', ringkasan: 'Tidak ada ucapan yang terdengar di rekaman ini.' }, 200, h);

    // 2. Teks → ringkasan
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: env.MODEL || 'claude-haiku-5-5',
        max_tokens: 700,
        system: 'Kamu asisten sales lapangan. Dari transkrip percakapan sales dengan pemilik toko, buat ringkasan singkat berbahasa Indonesia. Pakai butir-butir pendek dengan judul: Kesepakatan, Keluhan atau masalah, Permintaan toko, Tindak lanjut. Lewati judul yang kosong. Jangan menambah hal yang tidak ada di transkrip. Transkrip dibuat otomatis dan bisa salah dengar; tandai angka atau nama yang meragukan dengan (?).',
        messages: [{ role: 'user', content: `Toko: ${toko || '-'}\n\nTranskrip:\n${transkrip}` }],
      }),
    });
    if (!r.ok) return json({ transkrip, ringkasan: '(Ringkasan gagal dibuat. Transkrip tetap tersimpan.)' }, 200, h);
    const j = await r.json();
    const ringkasan = (j.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n').trim();
    return json({ transkrip, ringkasan }, 200, h);
  },
};
