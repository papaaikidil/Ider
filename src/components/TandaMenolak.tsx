import { useLiveQuery } from 'dexie-react-hooks';
import { db, tandaiMenolak, type Toko } from '../lib/db';
import { segarkanTokenDrive } from '../lib/drive';
import { aktivitasHariIni } from '../lib/nota';

/** Di halaman toko: catat bahwa hari ini toko didatangi tetapi tidak mau dititipi. */
export function TandaMenolak({ toko }: { toko: Toko }) {
  const notas = useLiveQuery(() => db.nota.where('tokoId').equals(toko.id!).toArray(), [toko.id]);
  if (!notas) return null;
  const h = aktivitasHariIni(notas, Date.now(), [toko]).get(toko.id!);
  if (h && !h.menolak) return null; // sudah ada titip / tagih / bayar hari ini
  const klik = (v: boolean) => { segarkanTokenDrive(); void tandaiMenolak(toko.id!, v); };
  if (h) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-[14px] border border-[#7C3AED] p-3">
        <p className="text-[13.5px] font-bold">Ditandai menolak dititipin hari ini</p>
        <button type="button" onClick={() => klik(false)} className="h-10 flex-none rounded-xl border border-edge bg-card px-3 text-[13px] font-bold text-ink">Batalkan</button>
      </div>
    );
  }
  return <button type="button" onClick={() => klik(true)} className="flex h-12 items-center justify-center rounded-[14px] border border-[#7C3AED] bg-card text-[14.5px] font-bold text-ink">Menolak dititipin</button>;
}
