import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { rp } from '../lib/format';
import { labelStatus, statusToko, WARNA } from '../lib/status';
import { useNav } from '../lib/nav';
import { Dot, Icon, Kosong, Pill } from '../components/ui';
import { aktivitasHariIni } from '../lib/nota';
import { tokoJadwalHariIni } from './Home';
import { gayaHariIni, TandaHariIni } from '../components/TandaHariIni';

export default function DaftarToko() {
  const nav = useNav();
  const semua = useLiveQuery(() => db.toko.toArray(), []);
  const notas = useLiveQuery(() => db.nota.toArray(), []);
  const sudah = aktivitasHariIni(notas ?? [], Date.now(), semua ?? []);
  const jadwal = new Set(tokoJadwalHariIni(semua ?? [], notas ?? []).map((t) => t.id));
  const [q, setQ] = useState('');
  const [nonaktif, setNonaktif] = useState(false);
  const list = useMemo(() => {
    const k = q.trim().toLowerCase();
    return (semua ?? [])
      .filter((t) => t.aktif !== nonaktif)
      .filter((t) => !k || t.nama.toLowerCase().includes(k) || t.pemilik.toLowerCase().includes(k))
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  }, [semua, q, nonaktif]);

  return (
    <div className="flex flex-col gap-3 px-4 pb-24 pt-4">
      <header className="pt-safe flex items-center justify-between gap-3">
        <h1 className="text-[24px] font-extrabold tracking-[-0.02em]">Toko</h1>
        <button type="button" onClick={() => nav.buka({ n: 'tokoBaru' })} className="flex h-11 items-center gap-2 rounded-full border-0 bg-ink px-4 text-[14px] font-bold text-on-ink">
          <Icon n="camera" /> Toko baru
        </button>
      </header>
      <label className="flex h-12 items-center gap-2.5 rounded-[14px] border border-line bg-card px-3.5">
        <span className="text-sub"><Icon n="search" s={20} /></span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari toko atau pemilik" placeholder="Cari toko atau pemilik" className="min-w-0 flex-1 border-0 bg-transparent text-[15px] outline-none" />
      </label>
      <div className="flex gap-2">
        {[['Aktif', false], ['Nonaktif', true]].map(([l, v]) => (
          <button key={String(l)} type="button" aria-pressed={nonaktif === v} onClick={() => setNonaktif(v as boolean)}
            className={`h-11 rounded-full border px-4 text-[13px] font-bold ${nonaktif === v ? 'border-transparent bg-accent text-white' : 'border-line bg-card text-ink'}`}>{String(l)}</button>
        ))}
      </div>
      {list.length === 0 ? (
        <Kosong judul={q ? 'Tidak ketemu' : 'Belum ada toko'} isi={q ? 'Coba nama lain atau nama pemiliknya.' : 'Toko baru ditambah lewat foto di depan tokonya.'} />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-card">
          {list.map((t, i) => {
            const st = labelStatus(t);
            const h = sudah.get(t.id!);
            return (
              <button key={t.id} type="button" onClick={() => nav.buka({ n: 'detailToko', tokoId: t.id! })}
                className={`flex w-full items-center gap-3 border-0 px-3.5 py-3 text-left bg-transparent ${i > 0 ? 'border-t border-line2' : ''}`} style={gayaHariIni(h)}>
                <Dot warna={WARNA[statusToko(t)]} />
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <p className="truncate text-[15px] font-bold">{t.nama}</p>
                  <p className="truncate text-[12.5px] text-mute">{t.pemilik || 'Pemilik belum diisi'}</p>
                    <TandaHariIni h={h} jadwal={jadwal.has(t.id)} />
                </div>
                <div className="flex flex-col items-end gap-1">
                  <p className="text-[13px] font-bold">{t.piutang > 0 ? rp(t.piutang) : '–'}</p>
                  <Pill bg={st.bg} fg={st.fg}>{st.teks}</Pill>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
