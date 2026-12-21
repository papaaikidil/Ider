import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Catatan, type Rekaman } from '../lib/db';
import { waktuLengkap } from '../lib/format';
import { format } from '../lib/rekamStatus';
import { bukaPilihToko } from '../lib/pilihToko';
import { Icon } from './ui';
import { LembarCatatan } from './Catatan';
import { IsiRekaman } from './Rekaman';

type Item = { kunci: string; waktu: number } & ({ jenis: 'catatan'; c: Catatan } | { jenis: 'rekaman'; r: Rekaman });

function IsiCatatan({ c }: { c: Catatan }) {
  const [tersalin, setTersalin] = useState(false);
  return (
    <div className="flex flex-col gap-2.5">
      <p className="whitespace-pre-wrap rounded-xl bg-field p-3 text-[14.5px] leading-relaxed text-ink">{c.teks}</p>
      <div className="flex gap-2">
        <button type="button" onClick={() => { void navigator.clipboard?.writeText(c.teks).then(() => { setTersalin(true); setTimeout(() => setTersalin(false), 1500); }, () => undefined); }}
          className="h-10 flex-1 rounded-lg border border-edge bg-card text-[13px] font-bold text-ink">{tersalin ? 'Tersalin' : 'Salin'}</button>
        <button type="button" onClick={() => bukaPilihToko('catatan', c.id!)} className="h-10 flex-1 rounded-lg border border-edge bg-card text-[13px] font-bold text-ink">Pindah toko</button>
        <button type="button" onClick={() => { if (confirm('Hapus catatan ini?')) void db.catatan.delete(c.id!); }}
          className="h-10 flex-1 rounded-lg border border-edge bg-card text-[13px] font-bold text-bad-ink">Hapus</button>
      </div>
    </div>
  );
}

/** Semua catatan dan rekaman satu toko, terbaru di atas. Ketuk satu untuk membukanya. */
export function CatatanDanRekaman({ tokoId, namaToko }: { tokoId: number; namaToko: string }) {
  const daftar = useLiveQuery(async (): Promise<Item[]> => {
    const c = await db.catatan.where('tokoId').equals(tokoId).toArray();
    const r = await db.rekaman.where('tokoId').equals(tokoId).toArray();
    return [
      ...c.map((x) => ({ jenis: 'catatan' as const, kunci: `c${x.id}`, waktu: x.waktu, c: x })),
      ...r.map((x) => ({ jenis: 'rekaman' as const, kunci: `r${x.id}`, waktu: x.waktu, r: x })),
    ].sort((a, b) => b.waktu - a.waktu);
  }, [tokoId]);
  const [buka, setBuka] = useState<string>();
  const [tulis, setTulis] = useState(false);

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-bold">Catatan & rekaman{daftar?.length ? ` · ${daftar.length}` : ''}</h2>
        <button type="button" onClick={() => setTulis(true)} className="inline-flex h-9 items-center gap-1 rounded-full border border-edge bg-card px-3 text-[12.5px] font-bold text-ink">
          <Icon n="plus" s={15} /> Tulis catatan
        </button>
      </div>
      {!daftar?.length ? (
        <p className="text-[13px] text-sub">Belum ada. Rekaman dan catatan dari tombol + bisa dimasukkan ke toko ini.</p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-card">
          {daftar.map((it, i) => {
            const terbuka = buka === it.kunci;
            const rekaman = it.jenis === 'rekaman';
            return (
              <div key={it.kunci} className={i ? 'border-t border-line2' : ''}>
                <button type="button" aria-expanded={terbuka} onClick={() => setBuka(terbuka ? undefined : it.kunci)}
                  className="flex w-full items-start gap-3 border-0 bg-transparent px-3.5 py-3 text-left">
                  <span className={`mt-0.5 flex size-9 flex-none items-center justify-center rounded-full text-white ${rekaman ? 'bg-[#DC2626]' : 'bg-[#0F766E]'}`}>
                    <Icon n={rekaman ? 'mic' : 'note'} s={17} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-[14px] font-bold text-ink">
                      {rekaman ? `Rekaman · ${format(it.r.durasiMs)}` : 'Catatan'}{!rekaman && it.c.kunjunganId ? ' · saat kunjungan' : ''}
                    </span>
                    <span className="text-[12.5px] font-semibold text-sub">{waktuLengkap(it.waktu)}</span>
                    {!rekaman && !terbuka && <span className="line-clamp-2 text-[13px] leading-snug text-sub">{it.c.teks}</span>}
                  </span>
                  <span className={`mt-2 flex-none text-mute transition-transform ${terbuka ? 'rotate-90' : ''}`}><Icon n="next" s={18} /></span>
                </button>
                {terbuka && (
                  <div className="px-3.5 pb-3.5">
                    {rekaman ? <IsiRekaman r={it.r} namaToko={namaToko} /> : <IsiCatatan c={it.c} />}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {tulis && <LembarCatatan tokoId={tokoId} tutup={() => setTulis(false)} />}
    </section>
  );
}
