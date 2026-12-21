import { useState } from 'react';
import { isiDataContoh } from '../lib/db';
import { setSettings, useSettings } from '../lib/settings';
import { usePosisi } from '../lib/posisi';
import { Field, inputCls, TombolKedua, TombolUtama } from '../components/ui';

/** Layar pertama kali dipakai: kenalan singkat, lalu mulai kosong atau coba dengan data contoh. */
export default function Sambutan() {
  const s = useSettings();
  const { pos } = usePosisi();
  const [sibuk, setSibuk] = useState(false);

  const mulai = (contoh: boolean) => {
    setSibuk(true);
    const selesai = () => setSettings({ sudahSambut: true });
    if (contoh) void isiDataContoh(pos ?? { lat: -8.0654, lng: 111.9025 }).then(selesai, selesai);
    else selesai();
  };

  return (
    <div className="pt-safe pb-safe mx-auto flex h-dvh max-w-[480px] flex-col gap-6 overflow-y-auto bg-surface px-6 pb-6 pt-10 text-ink">
      <div className="flex flex-col items-start gap-4">
        <img src="./icon-192.png" alt="" width={64} height={64} className="rounded-2xl" />
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[28px] font-extrabold leading-tight tracking-[-0.02em]">Selamat datang di Ider</h1>
          <p className="text-[14.5px] leading-relaxed text-sub">Catat titipan di toko, hitung tagihan, dan kirim nota lewat WhatsApp. Semua tersimpan di HP ini dan jalan tanpa sinyal.</p>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-4">
        <Field label="Nama kamu"><input className={inputCls} value={s.nama} onChange={(e) => setSettings({ nama: e.target.value })} placeholder="mis. Wildan" /></Field>
        <Field label="Nama usaha (tampil di nota)"><input className={inputCls} value={s.usaha} onChange={(e) => setSettings({ usaha: e.target.value })} placeholder="boleh diisi nanti" /></Field>
      </div>

      <div className="mt-auto flex flex-col gap-2">
        <TombolUtama disabled={sibuk} onClick={() => mulai(false)}>Mulai dari kosong</TombolUtama>
        <TombolKedua disabled={sibuk} onClick={() => mulai(true)}>Coba dulu dengan data contoh</TombolKedua>
        <p className="px-2 text-center text-[12px] leading-snug text-mute">Data contoh bisa dihapus kapan saja lewat menu Akun. Pengaturan lain juga ada di sana.</p>
      </div>
    </div>
  );
}
