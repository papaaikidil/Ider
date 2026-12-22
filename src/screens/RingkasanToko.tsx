import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, siklusToko, type Toko } from '../lib/db';
import { hariPendek, rp } from '../lib/format';
import { aktivitasHariIni, hariTerlewat, nilaiTitip, qtyTitip, sisaNota, tanggalTagihNota } from '../lib/nota';
import { labelStatus, telatHari } from '../lib/status';
import { useNav } from '../lib/nav';
import { HeaderBack, Icon, Pill } from '../components/ui';
import { tokoJadwalHariIni } from './Home';
import { gayaHariIni, TandaHariIni } from '../components/TandaHariIni';

interface Baris { t: Toko; nilai: number; urut: number; baris1: string; baris2?: string; merah?: boolean }

/** Daftar toko dari kartu Beranda: yang lewat jatuh tempo bayar, atau yang barangnya masih dititip (belum ditagih). */
export default function RingkasanToko({ jenis }: { jenis: 'telat' | 'titip' }) {
  const nav = useNav();
  const toko = useLiveQuery(() => db.toko.toArray(), []);
  const notas = useLiveQuery(() => db.nota.toArray(), []);
  const now = Date.now();

  const baris = useMemo<Baris[]>(() => {
    if (!toko || !notas) return [];
    const hasil: Baris[] = [];
    for (const t of toko) {
      if (!t.aktif) continue;
      const milik = notas.filter((n) => n.tokoId === t.id);
      if (jenis === 'telat') {
        const telat = telatHari(t, now);
        if (telat <= 0) continue;
        const lewat = milik.filter((n) => sisaNota(n) > 0 && n.jatuhTempo !== undefined && n.jatuhTempo < now);
        const nilai = lewat.reduce((a, n) => a + sisaNota(n), 0);
        hasil.push({
          t, nilai, urut: -telat, merah: true,
          baris1: `Telat ${telat} hari · jatuh tempo ${hariPendek(t.jatuhTempo!)}`,
          baris2: `${lewat.length} nota${t.piutang > nilai ? ` · total piutang ${rp(t.piutang)}` : ''}`,
        });
      } else {
        const titip = milik.filter((n) => n.status === 'titip');
        if (!titip.length) continue;
        const tgl = Math.min(...titip.map((n) => tanggalTagihNota(n, siklusToko(t))));
        const lw = hariTerlewat(tgl, now);
        hasil.push({
          t, nilai: titip.reduce((a, n) => a + nilaiTitip(n), 0), urut: tgl, merah: lw > 0,
          baris1: `${titip.reduce((a, n) => a + qtyTitip(n), 0)} pcs · ${titip.length} nota belum ditagih`,
          baris2: lw > 0 ? `Jadwal tagih lewat ${lw} hari (${hariPendek(tgl)})` : `Ditagih ${hariPendek(tgl)}`,
        });
      }
    }
    return hasil.sort((a, b) => a.urut - b.urut);
  }, [toko, notas, jenis, now]);

  if (!toko || !notas) return null;
  const sudah = aktivitasHariIni(notas, now, toko);
  const jadwal = new Set(tokoJadwalHariIni(toko, notas, now).map((t) => t.id));
  const total = baris.reduce((a, b) => a + b.nilai, 0);
  const judul = jenis === 'telat' ? 'Lewat jatuh tempo' : 'Barang di toko';
  const ket = jenis === 'telat' ? 'Sisa bayar yang sudah lewat tanggal jatuh temponya.' : 'Barang titipan yang belum ditagih, urut dari jadwal tagih paling dekat.';

  return (
    <div className="flex h-full flex-col">
      <HeaderBack judul={judul} sub={`${baris.length} toko`} />
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto *:shrink-0 px-4 pb-6">
        <div className="flex flex-col gap-0.5 rounded-2xl bg-field p-3.5">
          <p className="text-[12.5px] font-semibold text-sub">Total</p>
          <p className={`text-[24px] font-extrabold ${jenis === 'telat' ? 'text-bad-ink' : ''}`}>{rp(total)}</p>
          <p className="text-[12.5px] leading-snug text-sub">{ket}</p>
        </div>
        {!baris.length ? (
          <p className="rounded-2xl border border-line bg-card p-4 text-[13.5px] text-sub">{jenis === 'telat' ? 'Tidak ada toko yang lewat jatuh tempo.' : 'Tidak ada barang yang masih dititip.'}</p>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-line bg-card [&>*+*]:border-t [&>*+*]:border-line2">
            {baris.map((b) => {
              const st = labelStatus(b.t, now);
              const h = sudah.get(b.t.id!);
              return (
                <button key={b.t.id} type="button" onClick={() => nav.buka({ n: 'detailToko', tokoId: b.t.id! })} className={`flex w-full items-center gap-3 border-0 px-3.5 py-3 text-left text-ink bg-transparent`} style={gayaHariIni(h)}>
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <p className="truncate text-[15px] font-bold">{b.t.nama}</p>
                    <p className="truncate text-[12.5px] text-sub">{b.baris1}</p>
                    {b.baris2 && <p className={`truncate text-[12px] font-bold ${b.merah ? 'text-bad-ink' : 'text-accent'}`}>{b.baris2}</p>}
                    <TandaHariIni h={h} jadwal={jadwal.has(b.t.id)} />
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <p className={`text-[14.5px] font-extrabold ${jenis === 'telat' ? 'text-bad-ink' : ''}`}>{rp(b.nilai)}</p>
                    <Pill bg={st.bg} fg={st.fg}>{st.teks}</Pill>
                  </div>
                  <span className="flex-none text-sub"><Icon n="next" s={18} /></span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
