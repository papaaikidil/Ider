import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { rp } from '../lib/format';
import { useNav } from '../lib/nav';
import { kejadianOmset, labelBatang, labelPeriode, rincianToko, ringkasPeriode, type Periode, type RingkasPeriode } from '../lib/omset';
import { HeaderBack, Icon } from '../components/ui';

const PERIODE: { k: Periode; l: string; n: number; ini: string; lalu: string }[] = [
  { k: 'hari', l: 'Harian', n: 14, ini: 'Hari ini', lalu: 'kemarin' },
  { k: 'minggu', l: 'Mingguan', n: 12, ini: 'Minggu ini', lalu: 'minggu lalu' },
  { k: 'bulan', l: 'Bulanan', n: 12, ini: 'Bulan ini', lalu: 'bulan lalu' },
  { k: 'tahun', l: 'Tahunan', n: 5, ini: 'Tahun ini', lalu: 'tahun lalu' },
];
type Ukuran = 'jual' | 'masuk';

const ringkas = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1).replace('.', ',')} jt` : n >= 1000 ? `${Math.round(n / 1000)} rb` : String(n));

/** Omset: penjualan (barang laku saat ditagih) dan uang masuk (pembayaran diterima), per hari/minggu/bulan/tahun. */
export default function Omset() {
  const nav = useNav();
  const notas = useLiveQuery(() => db.nota.toArray(), []);
  const lama = useLiveQuery(async () => ({ kunjungan: await db.kunjungan.toArray(), bayar: await db.bayar.toArray() }), []);
  const toko = useLiveQuery(() => db.toko.toArray(), []);
  const [p, setP] = useState<Periode>('hari');
  const [ukuran, setUkuran] = useState<Ukuran>('jual');
  const [pilih, setPilih] = useState(0); // indeks periode (0 = sekarang)
  const now = Date.now();

  const kej = useMemo(() => (notas && lama ? kejadianOmset(notas, lama) : []), [notas, lama]);
  const def = PERIODE.find((x) => x.k === p)!;
  const jumlah = p === 'tahun' ? Math.max(def.n, new Date(now).getFullYear() - Math.min(new Date(now).getFullYear(), ...kej.map((x) => new Date(x.waktu).getFullYear())) + 1) : def.n;
  const daftar = useMemo(() => ringkasPeriode(kej, p, jumlah, now), [kej, p, jumlah, now]);
  if (!notas || !lama || !toko) return null;

  const sel = daftar[Math.min(pilih, daftar.length - 1)];
  const sebelum = daftar[Math.min(pilih, daftar.length - 1) + 1];
  const nama = (id: number) => toko.find((t) => t.id === id)?.nama ?? 'Toko terhapus';
  const rinci = rincianToko(kej, sel.awal, sel.akhir);
  const judulSel = pilih === 0 ? `${def.ini} · ${labelPeriode(sel.awal, p)}` : labelPeriode(sel.awal, p);
  const banding = (a: number, b: number | undefined) => {
    if (!b) return null;
    const pct = Math.round(((a - b) / b) * 100);
    return { pct, teks: `${pct > 0 ? '+' : ''}${pct}% dari ${pilih === 0 ? def.lalu : 'sebelumnya'}` };
  };
  const bJual = banding(sel.jual, sebelum?.jual);

  return (
    <div className="flex h-full flex-col">
      <HeaderBack judul="Omset" sub="Penjualan dan uang masuk" />
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto *:shrink-0 px-4 pb-6">
        <div role="tablist" aria-label="Periode" className="grid grid-cols-4 gap-1 rounded-xl bg-field p-1">
          {PERIODE.map((x) => (
            <button key={x.k} type="button" role="tab" aria-selected={p === x.k} onClick={() => { setP(x.k); setPilih(0); }}
              className={`h-10 rounded-lg border-0 text-[13px] font-bold ${p === x.k ? 'bg-card text-ink shadow-[0_1px_3px_rgba(15,23,42,0.12)]' : 'bg-transparent text-sub'}`}>{x.l}</button>
          ))}
        </div>

        <section className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-4">
          <p className="text-[13px] font-bold text-sub">{judulSel}</p>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-0.5">
              <p className="text-[12.5px] font-semibold text-sub">Penjualan</p>
              <p className="text-[22px] font-extrabold leading-tight">{rp(sel.jual)}</p>
              {bJual && <p className={`text-[12px] font-bold ${bJual.pct >= 0 ? 'text-ok-ink' : 'text-bad-ink'}`}>{bJual.teks}</p>}
            </div>
            <div className="flex flex-col gap-0.5">
              <p className="text-[12.5px] font-semibold text-sub">Uang masuk</p>
              <p className="text-[22px] font-extrabold leading-tight">{rp(sel.masuk)}</p>
              <p className="text-[12px] text-sub">{sel.tagih} penagihan · {sel.toko} toko</p>
            </div>
          </div>
          <Grafik daftar={daftar} p={p} ukuran={ukuran} pilih={pilih} onPilih={setPilih} />
          <div role="group" aria-label="Isi grafik" className="flex gap-2 self-start">
            {([['jual', 'Penjualan'], ['masuk', 'Uang masuk']] as const).map(([k, l]) => (
              <button key={k} type="button" aria-pressed={ukuran === k} onClick={() => setUkuran(k)}
                className={`h-9 rounded-full px-3 text-[12.5px] font-bold ${ukuran === k ? 'border-2 border-accent bg-accent-soft text-accent' : 'border border-edge bg-card text-ink'}`}>{l}</button>
            ))}
          </div>
          <p className="text-[12px] leading-snug text-mute">Penjualan = barang laku saat nota ditagih. Uang masuk = pembayaran yang diterima, termasuk cicilan dan piutang lama.</p>
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="text-[15px] font-bold">Per toko · {labelPeriode(sel.awal, p)}</h2>
          {!rinci.length ? <p className="rounded-2xl border border-line bg-card p-4 text-[13.5px] text-sub">Belum ada penagihan atau pembayaran di periode ini.</p> : (
            <div className="overflow-hidden rounded-2xl border border-line bg-card [&>*+*]:border-t [&>*+*]:border-line2">
              {rinci.map((r) => (
                <button key={r.tokoId} type="button" onClick={() => nav.buka({ n: 'detailToko', tokoId: r.tokoId })} className="flex w-full items-center gap-3 border-0 bg-transparent px-3.5 py-3 text-left text-ink">
                  <p className="min-w-0 flex-1 truncate text-[14.5px] font-bold">{nama(r.tokoId)}</p>
                  <div className="flex flex-col items-end">
                    <p className="text-[14px] font-extrabold">{rp(r.jual)}</p>
                    <p className="text-[12px] text-sub">masuk {rp(r.masuk)}</p>
                  </div>
                  <span className="text-sub"><Icon n="next" s={18} /></span>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="text-[15px] font-bold">Riwayat {def.l.toLowerCase()}</h2>
          <div className="overflow-hidden rounded-2xl border border-line bg-card">
            <div className="grid grid-cols-[1fr_auto_auto] gap-x-3 border-b border-line2 px-3.5 py-2 text-[11.5px] font-bold uppercase tracking-wide text-sub">
              <span>Periode</span><span className="text-right">Penjualan</span><span className="w-[92px] text-right">Uang masuk</span>
            </div>
            {daftar.map((r, i) => (
              <button key={r.awal} type="button" onClick={() => setPilih(i)} aria-pressed={i === pilih}
                className={`grid w-full grid-cols-[1fr_auto_auto] items-center gap-x-3 border-0 px-3.5 py-2.5 text-left text-[13.5px] ${i ? 'border-t border-line2' : ''} ${i === pilih ? 'bg-accent-soft' : 'bg-transparent'} text-ink`}>
                <span className={`truncate ${i === pilih ? 'font-bold text-accent' : 'font-semibold'}`}>{i === 0 ? def.ini : labelPeriode(r.awal, p)}</span>
                <span className="text-right font-bold">{rp(r.jual)}</span>
                <span className="w-[92px] text-right text-sub">{rp(r.masuk)}</span>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

/** Grafik batang satu ukuran (tertua di kiri). Ketuk batang untuk memilih periode. */
function Grafik({ daftar, p, ukuran, pilih, onPilih }: { daftar: RingkasPeriode[]; p: Periode; ukuran: Ukuran; pilih: number; onPilih: (i: number) => void }) {
  const urut = [...daftar].reverse();
  const maks = Math.max(1, ...urut.map((r) => r[ukuran]));
  const atas = (() => { const e = 10 ** Math.floor(Math.log10(maks)); return Math.ceil(maks / e) * e; })();
  const tinggi = 132;
  return (
    <div role="img" aria-label={`Grafik ${ukuran === 'jual' ? 'penjualan' : 'uang masuk'} ${daftar.length} periode`} className="flex flex-col gap-1">
      <div className="relative" style={{ height: tinggi }}>
        {[1, 0.5].map((f) => (
          <div key={f} className="absolute inset-x-0 border-t border-dashed border-line2" style={{ top: tinggi * (1 - f) }}>
            <span className="absolute -top-2 right-0 bg-card pl-1 text-[10.5px] font-semibold text-mute">{ringkas(atas * f)}</span>
          </div>
        ))}
        <div className="absolute inset-x-0 bottom-0 border-t border-edge" />
        <div className="absolute inset-0 flex items-end gap-[3px] pr-9">
          {urut.map((r, j) => {
            const i = urut.length - 1 - j;
            const v = r[ukuran];
            const h = v ? Math.max(3, (v / atas) * tinggi) : 0;
            return (
              <button key={r.awal} type="button" onClick={() => onPilih(i)} aria-label={`${labelPeriode(r.awal, p)}: ${rp(v)}`} aria-pressed={i === pilih}
                className="flex h-full min-w-0 flex-1 items-end justify-center border-0 bg-transparent p-0">
                <span className="block w-full max-w-[18px] rounded-t-[4px] bg-accent" style={{ height: h, opacity: i === pilih ? 1 : 0.42 }} />
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex gap-[3px] pr-9">
        {urut.map((r, j) => {
          const i = urut.length - 1 - j;
          const tampil = urut.length <= 12 || j % 2 === (urut.length - 1) % 2;
          return <span key={r.awal} className={`min-w-0 flex-1 text-center text-[10.5px] ${i === pilih ? 'font-extrabold text-ink' : 'text-mute'}`}>{tampil ? labelBatang(r.awal, p) : ''}</span>;
        })}
      </div>
    </div>
  );
}
