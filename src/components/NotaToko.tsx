import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { hariPendek, rp } from '../lib/format';
import { hariTerlewat, LABEL_NOTA, nilaiTitip, qtyTitip, sisaNota, statusNota, tanggalTagihNota, type Nota, type StatusNota } from '../lib/nota';
import { useNav, type Nav } from '../lib/nav';
import { Icon } from './ui';

export const GAYA_NOTA: Record<StatusNota, string> = {
  titip: 'bg-accent-soft text-accent', lunas: 'bg-ok-soft text-ok-ink', dicicil: 'bg-warn-soft text-warn-ink', belum: 'bg-bad-soft text-bad-ink', tanpa: 'bg-field text-sub',
};

export function LabelNota({ s }: { s: StatusNota }) {
  return <span className={`whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wide ${GAYA_NOTA[s]}`}>{LABEL_NOTA[s]}</span>;
}

/** Urutan: belum ditagih (terlama dulu), lalu belum lunas, lalu selesai (terbaru dulu). */
export function urutNota(semua: Nota[]): Nota[] {
  const kelas = (n: Nota) => (n.status === 'titip' ? 0 : sisaNota(n) > 0 ? 1 : 2);
  const waktu = (n: Nota) => n.ditagih ?? n.dibuat;
  return [...semua].sort((a, b) => kelas(a) - kelas(b) || (kelas(a) === 0 ? a.dibuat - b.dibuat : waktu(b) - waktu(a)));
}

export const useNotaToko = (tokoId: number | undefined) =>
  useLiveQuery(async () => (tokoId ? urutNota(await db.nota.where('tokoId').equals(tokoId).toArray()) : []), [tokoId]);

/** Nilai yang ditagih bulan ini (dari nota yang ditagih sejak tanggal 1). */
export function tagihanBulanIni(semua: Nota[], now = Date.now()): number {
  const b = new Date(now); b.setDate(1); b.setHours(0, 0, 0, 0);
  return semua.filter((n) => n.status === 'ditagih' && !n.saldoAwal && (n.ditagih ?? 0) >= b.getTime()).reduce((a, n) => a + n.tagihan, 0);
}

/** Buka nota lalu langsung ke penagihannya; tombol kembali dari penagihan jatuh ke nota itu. */
export function tagihDariNota(nav: Nav, notaId: number) {
  nav.buka({ n: 'nota', notaId });
  nav.buka({ n: 'tagih', notaId });
}

/** Tombol utama sebuah toko: tagih nota yang masih dititip, atau titip barang bila tidak ada. */
export function TombolAksiToko({ tokoId, tinggi = 50 }: { tokoId: number; tinggi?: number }) {
  const nav = useNav();
  const notas = useNotaToko(tokoId);
  if (!notas) return <div style={{ height: tinggi }} />;
  const titip = notas.find((n) => n.status === 'titip');
  const cls = 'flex w-full items-center justify-center gap-2 rounded-[14px] border-0 bg-accent px-4 text-[15.5px] font-bold text-white';
  if (titip) {
    return (
      <button type="button" onClick={() => tagihDariNota(nav, titip.id!)} style={{ height: tinggi }} className={cls}>
        <Icon n="check" s={19} w={2.4} /><span>Tagih nota {titip.nomor}</span>
      </button>
    );
  }
  return (
    <button type="button" onClick={() => nav.buka({ n: 'titip', tokoId })} style={{ height: tinggi }} className={cls}>
      <Icon n="plus" s={19} w={2.4} /><span>{notas.length ? 'Titip barang' : 'Titip barang pertama'}</span>
    </button>
  );
}

function Baris({ n, siklus, onBuka }: { n: Nota; siklus: number; onBuka: () => void }) {
  const st = statusNota(n);
  const sisa = sisaNota(n);
  const telat = sisa > 0 && n.jatuhTempo !== undefined && Date.now() > n.jatuhTempo;
  const sub = n.status === 'titip'
    ? `Dititip ${hariPendek(n.dibuat)} · ${qtyTitip(n)} pcs · ${rp(nilaiTitip(n))}`
    : n.saldoAwal ? `Piutang lama ${rp(n.tagihan)}${sisa && sisa < n.tagihan ? ` · sisa ${rp(sisa)}` : ''}`
      : `Ditagih ${hariPendek(n.ditagih!)} · ${rp(n.tagihan)}${sisa && sisa < n.tagihan ? ` · sisa ${rp(sisa)}` : ''}`;
  return (
    <button type="button" onClick={onBuka} className="flex w-full items-center gap-3 border-0 bg-transparent px-3.5 py-3 text-left">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-center gap-2"><p className="text-[14px] font-bold">{n.nomor}</p><LabelNota s={st} /></div>
        <p className="truncate text-[12.5px] text-sub">{sub}</p>
        {sisa > 0 && n.jatuhTempo && <p className={`text-[12px] font-bold ${telat ? 'text-bad-ink' : 'text-warn-ink'}`}>{telat ? 'Lewat jatuh tempo' : 'Bayar paling lambat'} {hariPendek(n.jatuhTempo)}</p>}
        {n.status === 'titip' && (() => { const tg = tanggalTagihNota(n, siklus); const lw = hariTerlewat(tg); return <p className={`text-[12px] font-bold ${lw ? 'text-bad-ink' : 'text-accent'}`}>{lw ? `Jadwal tagih lewat ${lw} hari (${hariPendek(tg)})` : `Ditagih ${hariPendek(tg)}`}</p>; })()}
      </div>
      <span className="flex-none text-sub"><Icon n="next" s={18} /></span>
    </button>
  );
}

/** Daftar nota toko. Ketuk nota untuk melihat, menagih, atau mencatat pembayaran di nota itu. */
export function DaftarNota({ tokoId, notas, siklus }: { tokoId: number; notas: Nota[]; siklus: number }) {
  const nav = useNav();
  const aktif = notas.filter((n) => n.status === 'titip' || sisaNota(n) > 0);
  const selesai = notas.filter((n) => !(n.status === 'titip' || sisaNota(n) > 0));
  const kotak = 'overflow-hidden rounded-2xl border border-line bg-card [&>*+*]:border-t [&>*+*]:border-line2';
  const buka = (n: Nota) => nav.buka({ n: 'nota', notaId: n.id! });
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between">
        <h2 className="text-[15px] font-bold">Nota</h2>
        <button type="button" onClick={() => nav.buka({ n: 'titip', tokoId })} className="h-8 border-0 bg-transparent p-0 text-[13px] font-bold text-accent">+ Titip barang</button>
      </div>
      <ol className="m-0 grid list-none grid-cols-3 gap-1.5 p-0 text-[11.5px] leading-snug text-sub">
        {['Titip barang + tanggal tagih → nota dibuat', 'Hari tagih → buka nota itu, ketuk Tagih', 'Sisa uang → dicatat di nota yang sama'].map((x, i) => (
          <li key={x} className="flex gap-1.5 rounded-xl bg-field px-2 py-2"><b className="text-accent">{i + 1}</b><span>{x}</span></li>
        ))}
      </ol>
      {!notas.length ? <p className="text-[13px] text-sub">Belum ada nota. Mulai dengan titip barang.</p> : (
        <>
          {aktif.length > 0 && <div className={kotak}>{aktif.map((n) => <Baris key={n.id} n={n} siklus={siklus} onBuka={() => buka(n)} />)}</div>}
          {selesai.length > 0 && (
            <>
              <p className="pt-1 text-[12.5px] font-bold text-sub">Selesai</p>
              <div className={kotak}>{selesai.slice(0, 20).map((n) => <Baris key={n.id} n={n} siklus={siklus} onBuka={() => buka(n)} />)}</div>
            </>
          )}
        </>
      )}
    </section>
  );
}
