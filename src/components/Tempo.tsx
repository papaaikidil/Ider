import { akhirHari, DAY, hariPendek } from '../lib/format';

const keIsian = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const dariIsian = (v: string) => { const [y, m, d] = v.split('-').map(Number); return akhirHari(new Date(y, m - 1, d).getTime()); };

const namaJarak = (h: number) => (h === 0 ? 'Hari ini' : h === 1 ? 'Besok' : h === 2 ? 'Lusa' : h % 30 === 0 ? `${h / 30} bulan` : h % 7 === 0 ? `${h / 7} minggu` : `${h} hari`);

/**
 * Pilih tanggal (jatuh tempo bayar atau tanggal tagih). Nilai selalu akhir hari (23.59), jadi telat dihitung mulai besoknya.
 * Pilihan pertama selalu jarak kunjungan toko; `hari` menambah pilihan cepat lain.
 */
export function PilihTempo({ nilai, onUbah, siklusHari, mulai = Date.now(), hari = [7, 14, 30], label = 'Tanggal jatuh tempo', tanpaSiklus = false }: {
  nilai: number; onUbah: (ms: number) => void; siklusHari: number; mulai?: number; hari?: number[]; label?: string; tanpaSiklus?: boolean;
}) {
  const pilihan: [string, number][] = [
    ...(tanpaSiklus ? [] : [[`Kunjungan berikutnya · ${hariPendek(akhirHari(mulai + siklusHari * DAY))}`, akhirHari(mulai + siklusHari * DAY)] as [string, number]]),
    ...hari.map((h): [string, number] => [namaJarak(h), akhirHari(mulai + h * DAY)]),
  ];
  const unik = pilihan.filter(([, v], i) => pilihan.findIndex(([, w]) => w === v) === i);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {unik.map(([l, v]) => (
          <button key={l} type="button" aria-pressed={nilai === v} onClick={() => onUbah(v)}
            className={`h-10 rounded-full px-3.5 text-[13px] font-bold ${nilai === v ? 'border-2 border-accent bg-accent-soft text-accent' : 'border border-edge bg-card text-ink'}`}>{l}</button>
        ))}
      </div>
      <label className="flex h-12 items-center justify-between gap-3 rounded-xl border border-edge bg-card px-3.5">
        <span className="text-[13.5px] font-semibold text-sub">{label}</span>
        <input type="date" value={keIsian(nilai)} min={keIsian(Date.now())} onChange={(e) => { if (e.target.value) onUbah(dariIsian(e.target.value)); }}
          className="border-0 bg-transparent text-right text-[15px] font-bold text-ink" />
      </label>
    </div>
  );
}
