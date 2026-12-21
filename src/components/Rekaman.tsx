import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Rekaman } from '../lib/db';
import { prosesRekaman } from '../lib/ai';
import { hariPendek, jam } from '../lib/format';
import { bagikanBerkas } from '../lib/perangkat';
import { berhentiRekam, batalRekam, durasiMs, format, hapusGalat, jedaRekam, lanjutRekam, mulaiRekam, useRekam } from '../lib/rekamStatus';
import { Icon, Kartu, useBlobUrl } from './ui';

function useDetik() {
  const [n, setN] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setN(Date.now()), 500); return () => clearInterval(t); }, []);
  return n;
}

/** Kartu perekam: persetujuan → rekam → simpan. Dipakai di layar kunjungan dan detail toko. */
export function Perekam({ tokoId, namaToko }: { tokoId: number; namaToko: string }) {
  const r = useRekam();
  const now = useDetik();
  const [setuju, setSetuju] = useState(false);
  const aktifDiSini = r.status !== 'idle' && r.tokoId === tokoId;
  const aktifDiLain = r.status !== 'idle' && r.tokoId !== tokoId;

  return (
    <Kartu className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <span className="flex size-10 flex-none items-center justify-center rounded-xl bg-accent-soft text-accent"><Icon n="mic" s={20} /></span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-bold">Rekam percakapan</p>
          <p className="text-[12.5px] text-sub">Jadi transkrip dan ringkasan setelah selesai</p>
        </div>
      </div>

      {r.status === 'idle' && (
        <>
          <label className="flex items-start gap-3 rounded-xl bg-field p-3 text-[13px] leading-snug">
            <input type="checkbox" checked={setuju} onChange={(e) => setSetuju(e.target.checked)} className="mt-0.5 size-5 flex-none accent-[var(--accent)]" />
            <span>Pemilik toko sudah saya beri tahu dan setuju percakapan ini direkam.</span>
          </label>
          <button type="button" disabled={!setuju} onClick={() => void mulaiRekam(tokoId, namaToko)}
            className="flex h-12 items-center justify-center gap-2 rounded-xl border-0 bg-[#DC2626] text-[14px] font-bold text-white disabled:opacity-40">
            <Icon n="mic" /> Mulai rekam
          </button>
        </>
      )}

      {aktifDiSini && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between rounded-xl bg-[#FEE2E2] px-3 py-2.5 text-[#991B1B]">
            <span className="flex items-center gap-2 text-[13px] font-bold">
              <span className={`size-2.5 rounded-full bg-[#DC2626] ${r.status === 'rekam' ? 'animate-pulse' : ''}`} />
              {r.status === 'rekam' ? 'Merekam' : 'Dijeda'}
            </span>
            <span className="text-[18px] font-extrabold tabular-nums">{format(durasiMs(r, now))}</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => void (r.status === 'rekam' ? jedaRekam() : lanjutRekam())}
              className="flex h-12 items-center justify-center gap-2 rounded-xl border border-edge bg-card text-[14px] font-bold">
              <Icon n={r.status === 'rekam' ? 'pause' : 'play'} /> {r.status === 'rekam' ? 'Jeda' : 'Lanjut'}
            </button>
            <button type="button" onClick={() => void berhentiRekam()}
              className="flex h-12 items-center justify-center gap-2 rounded-xl border-0 bg-ink text-[14px] font-bold text-white">
              <Icon n="stop" /> Selesai
            </button>
          </div>
          <button type="button" onClick={() => void batalRekam()} className="h-9 border-0 bg-transparent text-[12.5px] font-bold text-[#B91C1C]">Buang rekaman ini</button>
        </div>
      )}

      {aktifDiLain && <p className="rounded-xl bg-[#FEF9C3] p-3 text-[13px] font-semibold text-[#713F12]">Sedang merekam di {r.namaToko}. Selesaikan dulu rekaman itu.</p>}

      {r.galat && (
        <div className="flex items-start justify-between gap-2 rounded-xl bg-[#FEE2E2] p-3 text-[13px] text-[#991B1B]">
          <p>{r.galat}</p>
          <button type="button" aria-label="Tutup" onClick={hapusGalat} className="border-0 bg-transparent p-0 text-[#991B1B]"><Icon n="x" s={16} /></button>
        </div>
      )}
    </Kartu>
  );
}

/** Pita merah di atas layar selama merekam, supaya sales tidak lupa mematikan. */
export function PitaRekam({ bukaToko }: { bukaToko: (id: number) => void }) {
  const r = useRekam();
  const now = useDetik();
  if (r.status === 'idle' || r.tokoId == null) return null;
  return (
    <div className="pt-safe flex flex-none items-center gap-3 bg-[#DC2626] px-4 py-2 text-white">
      <span className={`size-2.5 rounded-full bg-white ${r.status === 'rekam' ? 'animate-pulse' : ''}`} />
      <button type="button" onClick={() => bukaToko(r.tokoId!)} className="min-w-0 flex-1 truncate border-0 bg-transparent p-0 text-left text-[13px] font-bold text-white">
        {r.status === 'rekam' ? 'Merekam' : 'Dijeda'} · {r.namaToko} · {format(durasiMs(r, now))}
      </button>
      <button type="button" onClick={() => void berhentiRekam()} className="h-8 rounded-lg border-0 bg-white px-3 text-[12.5px] font-bold text-[#991B1B]">Selesai</button>
    </div>
  );
}

function KartuRekaman({ r, namaToko }: { r: Rekaman; namaToko: string }) {
  const url = useBlobUrl(r.audio);
  const [buka, setBuka] = useState(false);
  const [salin, setSalin] = useState('');
  const ringkasan = r.ringkasan ?? '';
  const salinTeks = async (teks: string, tanda: string) => {
    try { await navigator.clipboard.writeText(teks); setSalin(tanda); setTimeout(() => setSalin(''), 1500); } catch { /* clipboard diblokir */ }
  };
  return (
    <div className="flex flex-col gap-2.5 rounded-xl border border-line bg-card p-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13.5px] font-bold">{hariPendek(r.waktu)} · {jam(r.waktu)} · {format(r.durasiMs)}</p>
        <span className={`rounded-full px-2 py-0.5 text-[11.5px] font-bold ${r.status === 'selesai' ? 'bg-[#DCFCE7] text-[#166534]' : r.status === 'gagal' ? 'bg-[#FEE2E2] text-[#991B1B]' : r.status === 'proses' ? 'bg-accent-soft text-accent' : 'bg-[#F1F5F9] text-sub'}`}>
          {r.status === 'selesai' ? 'Siap' : r.status === 'gagal' ? 'Gagal' : r.status === 'proses' ? 'Diproses…' : 'Belum diproses'}
        </span>
      </div>
      {url && <audio controls src={url} className="h-10 w-full" />}
      {r.status === 'selesai' && (
        <>
          <div className="rounded-xl bg-accent-soft p-3">
            <p className="mb-1 flex items-center gap-1.5 text-[12px] font-bold text-accent"><Icon n="sparkle" s={14} /> Ringkasan</p>
            <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed">{ringkasan}</p>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setBuka(!buka)} className="h-10 flex-1 rounded-lg border border-edge bg-card text-[13px] font-bold">{buka ? 'Tutup transkrip' : 'Lihat transkrip'}</button>
            <button type="button" onClick={() => void salinTeks(ringkasan, 'r')} className="h-10 flex-1 rounded-lg border border-edge bg-card text-[13px] font-bold">{salin === 'r' ? 'Tersalin' : 'Salin ringkasan'}</button>
          </div>
          {buka && (
            <div className="flex flex-col gap-2 rounded-xl bg-field p-3">
              <p className="whitespace-pre-wrap text-[13px] leading-relaxed">{r.transkrip}</p>
              <button type="button" onClick={() => void salinTeks(r.transkrip ?? '', 't')} className="h-9 self-start border-0 bg-transparent p-0 text-[13px] font-bold text-accent">{salin === 't' ? 'Tersalin' : 'Salin transkrip'}</button>
            </div>
          )}
        </>
      )}
      {r.status === 'gagal' && <p className="text-[12.5px] text-[#991B1B]">{r.galat}</p>}
      <div className="flex gap-2">
        {(r.status === 'baru' || r.status === 'gagal') && (
          <button type="button" onClick={() => void prosesRekaman(r.id!, namaToko)} className="h-10 flex-1 rounded-lg border-0 bg-accent text-[13px] font-bold text-white">
            {r.status === 'gagal' ? 'Coba lagi' : 'Buat transkrip & ringkasan'}
          </button>
        )}
        <button type="button" onClick={() => void bagikanBerkas(r.audio, `rekaman-${r.waktu}.${r.mime.includes('webm') ? 'webm' : 'aac'}`, 'Rekaman percakapan')} className="h-10 rounded-lg border border-edge bg-card px-3 text-[13px] font-bold">Bagikan</button>
        <button type="button" onClick={() => { if (confirm('Hapus rekaman ini? Tidak bisa dikembalikan.')) void db.rekaman.delete(r.id!); }} className="h-10 rounded-lg border border-edge bg-card px-3 text-[13px] font-bold text-[#B91C1C]">Hapus</button>
      </div>
    </div>
  );
}

export function DaftarRekaman({ tokoId, namaToko }: { tokoId: number; namaToko: string }) {
  const list = useLiveQuery(() => db.rekaman.where('tokoId').equals(tokoId).reverse().sortBy('waktu'), [tokoId]);
  if (!list?.length) return null;
  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="text-[15px] font-bold">Rekaman percakapan</h2>
      {list.map((r) => <KartuRekaman key={r.id} r={r} namaToko={namaToko} />)}
    </section>
  );
}
