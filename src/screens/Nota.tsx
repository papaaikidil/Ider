import { useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { useLiveQuery } from 'dexie-react-hooks';
import { batalBayar, catatBayar, db, notaTerbaru, ubahCatatanNota, ubahJatuhTempo, type Kunjungan } from '../lib/db';
import { akhirHari, angka, DAY, hariPanjang, hariPendek, jam, rp, waktuLengkap } from '../lib/format';
import { labelBayar, statusNota, type StatusBayar } from '../lib/hitung';
import { getSettings } from '../lib/settings';
import { segarkanTokenDrive } from '../lib/drive';
import { PilihTempo } from '../components/Tempo';
import { useSettings } from '../lib/settings';
import { useNav } from '../lib/nav';
import { bagikanBerkas } from '../lib/perangkat';
import { Icon, Lapisan } from '../components/ui';

export default function Nota({ kunjunganId, baru }: { kunjunganId: number; baru?: boolean }) {
  const nav = useNav();
  const s = useSettings();
  const k = useLiveQuery(() => db.kunjungan.get(kunjunganId), [kunjunganId]);
  const toko = useLiveQuery(async () => (k ? db.toko.get(k.tokoId) : undefined), [k]);
  const cicilan = useLiveQuery(() => db.bayar.where('kunjunganId').equals(kunjunganId).sortBy('waktu'), [kunjunganId]);
  const terbaru = useLiveQuery(async () => (k ? (await notaTerbaru(k.tokoId))?.id === k.id : false), [k]);
  const ref = useRef<HTMLElement>(null);
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState('');
  const [lembar, setLembar] = useState<'bayar' | 'tempo' | 'catatan'>();
  if (!k || !toko || !cicilan || terbaru === undefined) return null;
  const totalCicilan = cicilan.reduce((a, b) => a + b.jumlah, 0);
  const st = statusNota(k, totalCicilan, terbaru);

  const kirim = async (judul: string) => {
    if (!ref.current) return;
    setSibuk(true); setGalat('');
    try {
      const url = await toPng(ref.current, { pixelRatio: 2, backgroundColor: '#FFFFFF' });
      const blob = await (await fetch(url)).blob();
      await bagikanBerkas(blob, `${k.nomor}.png`, judul);
    } catch (e) {
      if (!(e instanceof Error && /abort|cancel/i.test(e.name + e.message))) setGalat('Nota belum bisa dikirim. Coba lagi.');
    } finally {
      setSibuk(false);
    }
  };

  const retur = k.items.filter((i) => i.rusak > 0);
  const nama = toko.pemilik ? `${toko.nama} (${toko.pemilik})` : toko.nama;
  const lunas = st.sisaKini <= 0;
  const titipBaruQty = k.items.reduce((a, i) => a + i.titipBaru, 0);

  return (
    <div className="pt-safe pb-safe flex h-full flex-col gap-3.5 overflow-y-auto *:shrink-0 bg-surface px-6 pb-5 pt-4">
      {baru ? (
        <header className="flex items-center gap-3">
          <div className="flex size-12 flex-none items-center justify-center rounded-full bg-ok-soft text-ok-ink"><Icon n="check" s={24} w={2.6} /></div>
          <div className="flex flex-col gap-0.5">
            <h1 className="text-[19px] font-extrabold">{k.titipanAwal ? 'Titipan tersimpan' : 'Kunjungan tersimpan'}</h1>
            <p className="text-[13px] text-sub">Nota siap dikirim{toko.pemilik ? ` ke ${toko.pemilik}` : ''}</p>
          </div>
        </header>
      ) : (
        <header className="flex items-center gap-3">
          <button type="button" aria-label="Kembali" onClick={nav.kembali} className="flex size-11 flex-none items-center justify-center rounded-xl border border-line bg-card text-ink"><Icon n="back" /></button>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h1 className="truncate text-[19px] font-extrabold">Nota {k.nomor}</h1>
            <p className="truncate text-[13px] text-sub">{toko.nama} · {hariPendek(k.waktu)}</p>
          </div>
        </header>
      )}

      <article ref={ref} aria-label="Pratinjau nota" className="terang flex flex-col gap-3 rounded-2xl bg-white p-[18px] shadow-[0_6px_20px_rgba(15,23,42,0.10)]">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-col gap-0.5">
            <p className="text-[15px] font-extrabold">{s.usaha || 'Nama usaha'}</p>
            <p className="text-[12px] text-sub">{[s.hp, 'Nota titip'].filter(Boolean).join(' · ')}</p>
          </div>
          <div className="flex flex-col items-end gap-1">
            <p className="whitespace-nowrap text-[11.5px] font-semibold text-sub">{k.nomor}</p>
            {!k.titipanAwal && <LabelBayar status={st.status} />}
          </div>
        </div>
        <div className="border-t border-dashed border-edge" />
        <div className="flex flex-col gap-[3px] text-[12.5px]">
          <p><span className="text-sub">Toko </span><span className="font-bold">{nama}</span></p>
          <p><span className="text-sub">Waktu </span><span className="font-bold">{waktuLengkap(k.waktu)}</span></p>
        </div>

        {k.titipanAwal ? (
          <table className="w-full border-separate border-spacing-0 text-[12px]">
            <thead><tr>
              {['Produk', 'Titip', 'Jumlah'].map((h, i) => <th key={h} scope="col" className={`border-b border-edge py-1.5 font-bold text-sub ${i ? 'text-right' : 'text-left'}`}>{h}</th>)}
            </tr></thead>
            <tbody>
              {k.items.map((i) => (
                <tr key={i.produkId}><th scope="row" className="py-1.5 text-left font-semibold">{i.nama}</th><td className="text-right">{i.titipBaru}</td><td className="text-right">{angka(i.titipBaru * i.harga)}</td></tr>
              ))}
            </tbody>
            <tfoot><tr><th scope="row" className="pt-2 text-left text-[13px] font-extrabold">Nilai titipan</th><td /><td className="pt-2 text-right text-[13px] font-extrabold">{angka(k.stokSesudahNilai)}</td></tr></tfoot>
          </table>
        ) : (
          <table className="w-full border-separate border-spacing-0 text-[12px]">
            <thead><tr>
              {[['Produk', '40%'], ['Lalu', '13%'], ['Sisa', '13%'], ['Laku', '13%'], ['Jumlah', '21%']].map(([h, w], i) => (
                <th key={h} scope="col" style={{ width: w }} className={`border-b border-edge py-1.5 font-bold text-sub ${i ? 'text-right' : 'text-left'}`}>{h}</th>
              ))}
            </tr></thead>
            <tbody>
              {k.items.filter((i) => i.lalu > 0).map((i) => (
                <tr key={i.produkId}>
                  <th scope="row" className="py-1.5 text-left font-semibold">{i.nama.replace(/\s\d+\s?(g|ml)$/i, '')}</th>
                  <td className="text-right">{i.lalu}</td><td className="text-right">{i.ditemukan}</td>
                  <td className="text-right font-bold">{i.laku}</td><td className="text-right">{angka(i.subtotal)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><th scope="row" className="border-t border-edge pt-2 text-left text-[13px] font-extrabold">Tagihan</th><td className="border-t border-edge" /><td className="border-t border-edge" /><td className="border-t border-edge" /><td className="border-t border-edge pt-2 text-right text-[13px] font-extrabold">{angka(k.tagihan)}</td></tr></tfoot>
          </table>
        )}

        {retur.length > 0 && (
          <p className="rounded-lg bg-warn-soft px-2.5 py-1.5 text-[12px] font-semibold text-warn-ink">Retur ditarik: {retur.map((i) => `${i.nama.replace(/\s\d+\s?(g|ml)$/i, '')} ${i.rusak} (rusak)`).join(', ')}</p>
        )}

        {!k.titipanAwal && (
          <div className="flex flex-col gap-1 text-[12.5px]">
            <div className="flex justify-between"><span className="text-sub">Piutang sebelumnya</span><span className="font-bold">{rp(k.piutangSebelum)}</span></div>
            <div className="flex justify-between"><span className="text-sub">Dibayar saat kunjungan ({k.metode})</span><span className="font-bold">{rp(k.dibayar)}</span></div>
            {cicilan.map((b) => (
              <div key={b.id} className="flex justify-between"><span className="text-sub">Cicilan {hariPendek(b.waktu)} {jam(b.waktu)} ({b.metode})</span><span className="font-bold">{rp(b.jumlah)}</span></div>
            ))}
            <div className="flex justify-between text-[13.5px]"><span className="font-bold">Sisa piutang</span><span className={`font-extrabold ${lunas ? 'text-ok-ink' : 'text-warn-ink'}`}>{rp(st.sisaKini)}{lunas ? ' · Lunas' : ''}</span></div>
            {st.status === 'diteruskan' && <p className="text-[11.5px] text-sub">Sisa ini sudah dibawa ke nota kunjungan berikutnya.</p>}
            {(st.status === 'dicicil' || st.status === 'belum') && k.jatuhTempo && (
              <div className="flex justify-between rounded-lg bg-warn-soft px-2.5 py-1.5 text-warn-ink"><span className="font-semibold">Jatuh tempo</span><span className="font-extrabold">{hariPanjang(k.jatuhTempo)} {new Date(k.jatuhTempo).getFullYear()}</span></div>
            )}
          </div>
        )}
        {k.catatanNota && (
          <div className="rounded-lg border border-line px-2.5 py-2 text-[12.5px]"><p className="font-bold">Catatan</p><p className="whitespace-pre-wrap leading-snug">{k.catatanNota}</p></div>
        )}
        <div className="border-t border-dashed border-edge" />
        {!k.titipanAwal && !k.isiUlang && titipBaruQty > 0 && (
          <p className="text-[12px] leading-snug"><span className="text-sub">Titip baru: </span>{k.items.filter((i) => i.titipBaru > 0).map((i) => `${i.nama.replace(/\s\d+\s?(g|ml)$/i, '')} ${i.titipBaru}`).join(', ')}</p>
        )}
        <div className="flex justify-between gap-2 text-[12.5px]">
          <span className="text-sub">{titipBaruQty > 0 ? `Titip baru ${titipBaruQty} pcs` : 'Tanpa titip baru'}</span>
          <span className="font-bold">Barang di toko {rp(k.stokSesudahNilai)}</span>
        </div>
        <p className="text-center text-[11px] text-mute">Terima kasih · dicatat dengan Ider</p>
      </article>

      <div className="flex flex-wrap gap-2">
        {!k.titipanAwal && terbaru && st.sisaKini > 0 && (
          <button type="button" onClick={() => setLembar('bayar')} className="inline-flex h-10 items-center gap-1.5 rounded-full border-0 bg-accent px-3.5 text-[13px] font-bold text-white"><Icon n="plus" s={16} /> Catat pembayaran</button>
        )}
        {!k.titipanAwal && terbaru && st.sisaKini > 0 && (
          <button type="button" onClick={() => setLembar('tempo')} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-edge bg-card px-3.5 text-[13px] font-bold text-ink"><Icon n="calendar" s={16} /> Jatuh tempo</button>
        )}
        <button type="button" onClick={() => setLembar('catatan')} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-edge bg-card px-3.5 text-[13px] font-bold text-ink"><Icon n="note" s={16} /> {k.catatanNota ? 'Ubah catatan' : 'Tambah catatan'}</button>
        {terbaru && cicilan.length > 0 && st.sisaKini <= 0 && (
          <button type="button" onClick={() => setLembar('bayar')} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-edge bg-card px-3.5 text-[13px] font-bold text-ink">Riwayat pembayaran</button>
        )}
      </div>
      {st.status === 'diteruskan' && <p className="text-[12.5px] text-sub">Sisa nota ini sudah dibawa ke kunjungan berikutnya. Catat pembayaran di nota terbaru toko ini.</p>}

      <div className="flex items-start gap-2.5 rounded-xl bg-card/60 px-3.5 py-3 text-sub">
        <Icon n="info" className="mt-px flex-none" />
        <p className="text-[12.5px] leading-snug">Nota dikirim sebagai gambar. Pilih WhatsApp lalu pilih chat pemilik toko di layar berbagi. Bisa dikirim ulang dari riwayat toko.</p>
      </div>
      {galat && <p className="rounded-xl bg-bad-soft p-3 text-[13px] font-semibold text-bad-ink">{galat}</p>}

      <div className="mt-auto flex flex-col gap-2.5">
        <button type="button" disabled={sibuk} onClick={() => void kirim('Kirim nota')} className="flex h-[52px] items-center justify-center gap-2 rounded-[14px] border-0 bg-accent text-[15px] font-bold text-white disabled:opacity-50">
          <Icon n="chat" s={20} /><span>{sibuk ? 'Menyiapkan nota…' : `Kirim nota${toko.pemilik ? ` ke ${toko.pemilik}` : ''}`}</span>
        </button>
        <div className="grid grid-cols-2 gap-2.5">
          <button type="button" disabled={sibuk} onClick={() => void kirim('Simpan nota')} className="h-12 rounded-[14px] border border-edge bg-card text-[14px] font-bold text-ink disabled:opacity-50">Simpan gambar</button>
          <button type="button" onClick={() => (baru ? nav.tab('home') : nav.kembali())} className="h-12 rounded-[14px] border border-edge bg-card text-[14px] font-bold text-ink">{baru ? 'Selesai' : 'Kembali'}</button>
        </div>
      </div>

      {lembar === 'bayar' && <LembarBayar k={k} sisa={st.sisaKini} cicilan={cicilan} tutup={() => setLembar(undefined)} />}
      {lembar === 'tempo' && <LembarTempo k={k} siklus={toko.siklusHari ?? getSettings().siklus} tutup={() => setLembar(undefined)} />}
      {lembar === 'catatan' && <LembarCatatanNota k={k} tutup={() => setLembar(undefined)} />}
    </div>
  );
}

function LabelBayar({ status }: { status: StatusBayar }) {
  if (status === 'tanpa') return null;
  const gaya: Record<Exclude<StatusBayar, 'tanpa'>, string> = {
    lunas: 'bg-ok-soft text-ok-ink', dicicil: 'bg-warn-soft text-warn-ink', belum: 'bg-bad-soft text-bad-ink', diteruskan: 'bg-field text-sub',
  };
  return <span className={`whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wide ${gaya[status]}`}>{status === 'diteruskan' ? 'Sisa dibawa' : labelBayar[status]}</span>;
}

function Lembar({ judul, tutup, children }: { judul: string; tutup: () => void; children: React.ReactNode }) {
  return (
    <Lapisan tutup={tutup}>
      <section role="dialog" aria-label={judul} className="pb-safe relative flex max-h-[88%] flex-col gap-3 overflow-y-auto rounded-t-3xl bg-card px-5 pb-5 pt-5">
        <h2 className="text-[19px] font-extrabold">{judul}</h2>
        {children}
      </section>
    </Lapisan>
  );
}

function LembarBayar({ k, sisa, cicilan, tutup }: { k: Kunjungan; sisa: number; cicilan: { id?: number; waktu: number; jumlah: number; metode: string }[]; tutup: () => void }) {
  const [jumlah, setJumlah] = useState(sisa);
  const [metode, setMetode] = useState<'tunai' | 'transfer'>('tunai');
  const [galat, setGalat] = useState('');
  const simpan = async () => {
    segarkanTokenDrive();
    try { await catatBayar(k.id!, jumlah, metode); tutup(); } catch (e) { setGalat(e instanceof Error ? e.message : 'Gagal menyimpan'); }
  };
  return (
    <Lembar judul={sisa > 0 ? 'Catat pembayaran' : 'Riwayat pembayaran'} tutup={tutup}>
      {sisa > 0 && (
        <>
          <p className="text-[13.5px] text-sub">Sisa piutang <b className="text-ink">{rp(sisa)}</b></p>
          <div className="flex items-end gap-2">
            <label className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="text-[12.5px] font-semibold text-sub">Jumlah dibayar</span>
              <input inputMode="numeric" value={rp(jumlah)} onFocus={(e) => e.target.select()} autoFocus
                onChange={(e) => setJumlah(Math.min(sisa, parseInt(e.target.value.replace(/\D/g, ''), 10) || 0))}
                className="box-border h-12 w-full rounded-xl border border-edge bg-card px-3 text-[16px] font-bold text-ink" />
            </label>
            <div role="group" aria-label="Metode pembayaran" className="box-border flex h-12 flex-none overflow-hidden rounded-xl border border-edge">
              {(['tunai', 'transfer'] as const).map((m) => (
                <button key={m} type="button" aria-pressed={metode === m} onClick={() => setMetode(m)}
                  className={`h-[46px] border-0 px-3 text-[13px] font-bold ${metode === m ? 'bg-accent text-white' : 'bg-card text-ink'}`}>{m === 'tunai' ? 'Tunai' : 'Transfer'}</button>
              ))}
            </div>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setJumlah(sisa)} className={`h-10 rounded-full px-3.5 text-[13px] font-bold ${jumlah === sisa ? 'border-2 border-accent bg-accent-soft text-accent' : 'border border-edge bg-card text-ink'}`}>Lunasi semua</button>
            {sisa >= 2000 && <button type="button" onClick={() => setJumlah(Math.round(sisa / 2 / 1000) * 1000)} className="h-10 rounded-full border border-edge bg-card px-3.5 text-[13px] font-bold text-ink">Setengah</button>}
          </div>
          <p className="text-[12.5px] text-sub">{jumlah >= sisa ? 'Nota jadi LUNAS dan toko tidak lagi dinilai telat bayar.' : `Sisa setelah ini ${rp(sisa - jumlah)}. Jatuh tempo tetap.`}</p>
          {galat && <p className="rounded-xl bg-bad-soft p-3 text-[13px] text-bad-ink">{galat}</p>}
          <button type="button" disabled={jumlah <= 0} onClick={() => void simpan()} className="h-12 rounded-xl border-0 bg-accent text-[15px] font-bold text-white disabled:opacity-40">Simpan pembayaran</button>
        </>
      )}
      {cicilan.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <p className="text-[13px] font-bold">Pembayaran tercatat</p>
          {cicilan.map((b) => (
            <div key={b.id} className="flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2">
              <span className="text-[13px]">{waktuLengkap(b.waktu)} · {b.metode}<br /><b>{rp(b.jumlah)}</b></span>
              <button type="button" onClick={() => { if (confirm('Batalkan pembayaran ini? Piutang toko dikembalikan.')) void batalBayar(b.id!).catch((e: unknown) => setGalat(e instanceof Error ? e.message : 'Gagal')); }}
                className="h-9 flex-none rounded-lg border border-edge bg-card px-3 text-[12.5px] font-bold text-bad-ink">Batalkan</button>
            </div>
          ))}
        </div>
      )}
      {sisa <= 0 && galat && <p className="rounded-xl bg-bad-soft p-3 text-[13px] text-bad-ink">{galat}</p>}
      <button type="button" onClick={tutup} className="h-12 rounded-xl border border-edge bg-card text-[14px] font-bold text-ink">Tutup</button>
    </Lembar>
  );
}

function LembarTempo({ k, siklus, tutup }: { k: Kunjungan; siklus: number; tutup: () => void }) {
  const [tempo, setTempo] = useState(k.jatuhTempo ?? akhirHari(Date.now() + siklus * DAY));
  const [galat, setGalat] = useState('');
  return (
    <Lembar judul="Jatuh tempo pembayaran" tutup={tutup}>
      <p className="text-[13px] text-sub">Toko dinilai telat bayar mulai sehari setelah tanggal ini.</p>
      <PilihTempo nilai={tempo} onUbah={setTempo} siklusHari={siklus} />
      {galat && <p className="rounded-xl bg-bad-soft p-3 text-[13px] text-bad-ink">{galat}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={tutup} className="h-12 rounded-xl border border-edge bg-card text-[14px] font-bold text-ink">Batal</button>
        <button type="button" onClick={() => { segarkanTokenDrive(); void ubahJatuhTempo(k.id!, tempo).then(tutup, (e: unknown) => setGalat(e instanceof Error ? e.message : 'Gagal')); }}
          className="h-12 rounded-xl border-0 bg-accent text-[14px] font-bold text-white">Simpan</button>
      </div>
    </Lembar>
  );
}

function LembarCatatanNota({ k, tutup }: { k: Kunjungan; tutup: () => void }) {
  const [teks, setTeks] = useState(k.catatanNota ?? '');
  return (
    <Lembar judul="Catatan di nota" tutup={tutup}>
      <p className="-mt-1 text-[13px] text-sub">Ikut tercetak di nota dan dibaca pemilik toko. Kosongkan untuk menghapus.</p>
      <textarea rows={4} value={teks} onChange={(e) => setTeks(e.target.value)} autoFocus placeholder="Mis. sisa dibayar tanggal 28, barang pengganti menyusul"
        className="box-border w-full resize-y rounded-xl border border-edge bg-card px-3.5 py-3 text-[15px] leading-relaxed text-ink" />
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={tutup} className="h-12 rounded-xl border border-edge bg-card text-[14px] font-bold text-ink">Batal</button>
        <button type="button" onClick={() => { segarkanTokenDrive(); void ubahCatatanNota(k.id!, teks).then(tutup); }} className="h-12 rounded-xl border-0 bg-accent text-[14px] font-bold text-white">Simpan</button>
      </div>
    </Lembar>
  );
}
