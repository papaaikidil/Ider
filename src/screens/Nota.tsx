import { useRef, useState, type ReactNode } from 'react';
import { toPng } from 'html-to-image';
import { useLiveQuery } from 'dexie-react-hooks';
import { batalBayarNota, batalTagih, catatBayarNota, db, hapusNotaTitip, ubahCatatanNotaTitip, ubahTanggalTagih, ubahTempoNota } from '../lib/db';
import { akhirHari, angka, DAY, hariPanjang, hariPendek, jam, rp, waktuLengkap } from '../lib/format';
import { hariTerlewat, hitungTagih, nilaiTitip, qtyTitip, sisaNota, statusNota, tanggalTagihNota, type Nota as TNota } from '../lib/nota';
import { LabelNota } from '../components/NotaToko';
import { getSettings, useSettings } from '../lib/settings';
import { useNav } from '../lib/nav';
import { bagikanBerkas } from '../lib/perangkat';
import { segarkanTokenDrive } from '../lib/drive';
import { PilihTempo } from '../components/Tempo';
import { Icon, Lapisan } from '../components/ui';

const pendek = (nama: string) => nama.replace(/\s\d+\s?(g|ml|kg|l)$/i, '');

/** Satu nota = satu titipan dan penagihannya. Semua tindakan (tagih, bayar, tempo, catatan) dilakukan di sini. */
export default function Nota({ notaId, baru }: { notaId: number; baru?: boolean }) {
  const nav = useNav();
  const s = useSettings();
  const n = useLiveQuery(() => db.nota.get(notaId), [notaId]);
  const toko = useLiveQuery(async () => (n ? db.toko.get(n.tokoId) : undefined), [n?.tokoId]);
  const asal = useLiveQuery(async () => (n?.asal ? db.nota.get(n.asal) : null), [n?.asal]);
  const lanjutan = useLiveQuery(async () => (n?.lanjutan ? db.nota.get(n.lanjutan) : null), [n?.lanjutan]);
  const ref = useRef<HTMLElement>(null);
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState('');
  const [lembar, setLembar] = useState<'bayar' | 'tempo' | 'catatan' | 'tagih'>();
  if (!n || !toko || asal === undefined || lanjutan === undefined) return null;

  const st = statusNota(n);
  const sisa = sisaNota(n);
  const h = n.status === 'ditagih' ? hitungTagih(n.items) : null;
  const nama = toko.pemilik ? `${toko.nama} (${toko.pemilik})` : toko.nama;
  const siklus = toko.siklusHari ?? getSettings().siklus;
  const tglTagih = n.status === 'titip' ? tanggalTagihNota(n, siklus) : undefined;
  const lewatTagih = tglTagih ? hariTerlewat(tglTagih) : 0;

  const kirim = async (judul: string) => {
    if (!ref.current) return;
    setSibuk(true); setGalat('');
    try {
      const url = await toPng(ref.current, { pixelRatio: 2, backgroundColor: '#FFFFFF' });
      await bagikanBerkas(await (await fetch(url)).blob(), `${n.nomor}.png`, judul);
    } catch (e) {
      if (!(e instanceof Error && /abort|cancel/i.test(e.name + e.message))) setGalat('Nota belum bisa dikirim. Coba lagi.');
    } finally { setSibuk(false); }
  };
  const coba = (f: () => Promise<unknown>) => { setGalat(''); void f().catch((e: unknown) => setGalat(e instanceof Error ? e.message : 'Gagal')); };

  const judulBaru = n.status === 'titip' ? 'Titipan tersimpan' : 'Penagihan tersimpan';
  const chip = 'inline-flex h-10 items-center gap-1.5 rounded-full border border-edge bg-card px-3.5 text-[13px] font-bold text-ink';

  return (
    <div className="pt-safe pb-safe flex h-full flex-col gap-3.5 overflow-y-auto *:shrink-0 bg-surface px-5 pb-5 pt-4">
      {baru ? (
        <header className="flex items-center gap-3">
          <div className="flex size-12 flex-none items-center justify-center rounded-full bg-ok-soft text-ok-ink"><Icon n="check" s={24} w={2.6} /></div>
          <div className="flex flex-col gap-0.5"><h1 className="text-[19px] font-extrabold">{judulBaru}</h1><p className="text-[13px] text-sub">{n.status === 'titip' ? 'Kunjungan berikutnya, buka nota ini lalu ketuk Tagih' : `Nota siap dikirim${toko.pemilik ? ` ke ${toko.pemilik}` : ''}`}</p></div>
        </header>
      ) : (
        <header className="flex items-center gap-3">
          <button type="button" aria-label="Kembali" onClick={nav.kembali} className="flex size-11 flex-none items-center justify-center rounded-xl border border-line bg-card text-ink"><Icon n="back" /></button>
          <div className="flex min-w-0 flex-col gap-0.5"><h1 className="truncate text-[19px] font-extrabold">Nota {n.nomor}</h1><p className="truncate text-[13px] text-sub">{toko.nama}</p></div>
        </header>
      )}

      {/* Tindakan utama nota ini */}
      {lewatTagih > 0 && !baru && <p className="rounded-xl bg-bad-soft px-3 py-2.5 text-[13px] font-bold text-bad-ink">Jadwal tagih sudah lewat {lewatTagih} hari</p>}
      {n.status === 'titip' && !baru && (
        <button type="button" onClick={() => nav.buka({ n: 'tagih', notaId })} className="flex h-[56px] items-center justify-center gap-2 rounded-[14px] border-0 bg-accent text-[16px] font-extrabold text-white shadow-[0_4px_12px_rgba(15,23,42,0.18)]">
          <Icon n="check" s={20} w={2.4} /> Tagih nota ini
        </button>
      )}
      {n.status === 'ditagih' && sisa > 0 && (
        <button type="button" onClick={() => setLembar('bayar')} className="flex h-[52px] items-center justify-center gap-2 rounded-[14px] border-0 bg-accent text-[15px] font-bold text-white">
          <Icon n="plus" s={18} /> Catat pembayaran · sisa {rp(sisa)}
        </button>
      )}

      <article ref={ref} aria-label="Pratinjau nota" className="terang flex flex-col gap-3 rounded-2xl bg-white p-[18px] text-ink shadow-[0_6px_20px_rgba(15,23,42,0.10)]">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-col gap-0.5">
            <p className="text-[15px] font-extrabold">{s.usaha || 'Nama usaha'}</p>
            <p className="text-[12px] text-sub">{[s.hp, 'Nota titip'].filter(Boolean).join(' · ')}</p>
          </div>
          <div className="flex flex-col items-end gap-1"><p className="whitespace-nowrap text-[11.5px] font-semibold text-sub">{n.nomor}</p><LabelNota s={st} /></div>
        </div>
        <div className="border-t border-dashed border-edge" />
        <p className="text-[12.5px]"><span className="text-sub">Toko </span><b>{nama}</b></p>

        {!n.saldoAwal && (
          <div className="flex flex-col gap-1.5">
            <p className="text-[11.5px] font-extrabold uppercase tracking-wide text-sub">Titipan · {waktuLengkap(n.dibuat)}</p>
            <table className="w-full border-separate border-spacing-0 text-[12px]">
              <thead><tr>{['Produk', 'Titip', 'Harga', 'Nilai'].map((x, i) => <th key={x} scope="col" className={`border-b border-edge py-1.5 font-bold text-sub ${i ? 'text-right' : 'text-left'}`}>{x}</th>)}</tr></thead>
              <tbody>{n.items.map((i) => (
                <tr key={i.produkId}><th scope="row" className="py-1 text-left font-semibold">{pendek(i.nama)}</th><td className="text-right">{i.titip}</td><td className="text-right">{angka(i.harga)}</td><td className="text-right">{angka(i.titip * i.harga)}</td></tr>
              ))}</tbody>
              <tfoot><tr><th scope="row" className="border-t border-edge pt-1.5 text-left font-extrabold">Total</th><td className="border-t border-edge pt-1.5 text-right font-bold">{qtyTitip(n)}</td><td className="border-t border-edge" /><td className="border-t border-edge pt-1.5 text-right font-extrabold">{angka(nilaiTitip(n))}</td></tr></tfoot>
            </table>
            {asal && <p className="text-[11.5px] text-sub">Termasuk sisa barang dari nota {asal.nomor}.</p>}
            {tglTagih && (
              <div className="flex justify-between rounded-lg bg-accent-soft px-2.5 py-1.5 text-[12.5px] text-accent"><span className="font-semibold">Akan ditagih</span><span className="font-extrabold">{hariPanjang(tglTagih)} {new Date(tglTagih).getFullYear()}</span></div>
            )}
          </div>
        )}

        {h && !n.saldoAwal && (
          <div className="flex flex-col gap-1.5">
            <div className="border-t border-dashed border-edge" />
            <p className="text-[11.5px] font-extrabold uppercase tracking-wide text-sub">Penagihan · {waktuLengkap(n.ditagih!)}</p>
            <table className="w-full border-separate border-spacing-0 text-[12px]">
              <thead><tr>{['Produk', 'Titip', 'Sisa', 'Laku', 'Jumlah'].map((x, i) => <th key={x} scope="col" className={`border-b border-edge py-1.5 font-bold text-sub ${i ? 'text-right' : 'text-left'}`}>{x}</th>)}</tr></thead>
              <tbody>{h.baris.map((b) => (
                <tr key={b.produkId}><th scope="row" className="py-1 text-left font-semibold">{pendek(b.nama)}</th><td className="text-right">{b.titip}</td><td className="text-right">{b.sisa}</td><td className="text-right font-bold">{b.laku}</td><td className="text-right">{angka(b.subtotal)}</td></tr>
              ))}</tbody>
            </table>
            {h.totalRusak > 0 && <p className="rounded-lg bg-warn-soft px-2.5 py-1 text-[11.5px] font-semibold text-warn-ink">Ditarik rusak: {h.baris.filter((b) => b.rusak).map((b) => `${pendek(b.nama)} ${b.rusak}`).join(', ')}</p>}
          </div>
        )}

        {n.status === 'ditagih' && (
          <div className="flex flex-col gap-1 text-[12.5px]">
            <div className="flex justify-between text-[14px]"><span className="font-extrabold">{n.saldoAwal ? 'Piutang lama' : 'Tagihan'}</span><span className="font-extrabold">{rp(n.tagihan)}</span></div>
            {n.pembayaran.map((p, i) => (
              <div key={i} className="flex justify-between"><span className="text-sub">Dibayar {hariPendek(p.waktu)} {jam(p.waktu)} ({p.metode})</span><span className="font-bold">{rp(p.jumlah)}</span></div>
            ))}
            <div className="flex justify-between text-[13.5px]"><span className="font-bold">Sisa</span><span className={`font-extrabold ${sisa ? 'text-warn-ink' : 'text-ok-ink'}`}>{rp(sisa)}{sisa ? '' : ' · Lunas'}</span></div>
            {sisa > 0 && n.jatuhTempo && (
              <div className="flex justify-between rounded-lg bg-warn-soft px-2.5 py-1.5 text-warn-ink"><span className="font-semibold">Bayar paling lambat</span><span className="font-extrabold">{hariPanjang(n.jatuhTempo)} {new Date(n.jatuhTempo).getFullYear()}</span></div>
            )}
          </div>
        )}

        {n.status === 'ditagih' && !n.saldoAwal && (
          <p className="text-[12px] leading-snug">
            <span className="text-sub">Barang sesudahnya: </span>
            {lanjutan ? <b>{qtyTitip(lanjutan)} pcs dititip lagi ({lanjutan.items.map((i) => `${pendek(i.nama)} ${i.titip}`).join(', ')}) · nota {lanjutan.nomor}</b> : <b>sisa dibawa pulang</b>}
          </p>
        )}

        {n.catatan && <div className="rounded-lg border border-line px-2.5 py-2 text-[12.5px]"><p className="font-bold">Catatan</p><p className="whitespace-pre-wrap leading-snug">{n.catatan}</p></div>}
        <p className="text-center text-[11px] text-mute">Terima kasih · dicatat dengan Ider</p>
      </article>

      {/* Tindakan lain */}
      <div className="flex flex-wrap gap-2">
        {n.status === 'ditagih' && sisa > 0 && <button type="button" onClick={() => setLembar('tempo')} className={chip}><Icon n="calendar" s={16} /> Ubah jatuh tempo</button>}
        {n.status === 'ditagih' && n.pembayaran.length > 0 && <button type="button" onClick={() => setLembar('bayar')} className={chip}>Riwayat bayar</button>}
        <button type="button" onClick={() => setLembar('catatan')} className={chip}><Icon n="note" s={16} /> {n.catatan ? 'Ubah catatan' : 'Tambah catatan'}</button>
        {n.status === 'titip' && <button type="button" onClick={() => setLembar('tagih')} className={chip}><Icon n="calendar" s={16} /> Ubah tanggal tagih</button>}
        {n.status === 'titip' && <button type="button" onClick={() => nav.buka({ n: 'titip', tokoId: n.tokoId, notaId })} className={chip}>Ubah titipan</button>}
        {lanjutan && <button type="button" onClick={() => nav.buka({ n: 'nota', notaId: lanjutan.id! })} className={chip}>Nota titip berikutnya</button>}
        {asal && <button type="button" onClick={() => nav.buka({ n: 'nota', notaId: asal.id! })} className={chip}>Nota sebelumnya</button>}
      </div>
      {galat && <p className="rounded-xl bg-bad-soft p-3 text-[13px] font-semibold text-bad-ink">{galat}</p>}

      <div className="mt-auto flex flex-col gap-2.5">
        <button type="button" disabled={sibuk} onClick={() => void kirim('Kirim nota')} className="flex h-[52px] items-center justify-center gap-2 rounded-[14px] border border-edge bg-card text-[15px] font-bold text-ink disabled:opacity-50">
          <Icon n="chat" s={20} /><span>{sibuk ? 'Menyiapkan nota…' : `Kirim gambar nota${toko.pemilik ? ` ke ${toko.pemilik}` : ''}`}</span>
        </button>
        <div className="grid grid-cols-2 gap-2.5">
          <button type="button" disabled={sibuk} onClick={() => void kirim('Simpan nota')} className="h-12 rounded-[14px] border border-edge bg-card text-[14px] font-bold text-ink disabled:opacity-50">Simpan gambar</button>
          <button type="button" onClick={nav.kembali} className="h-12 rounded-[14px] border border-edge bg-card text-[14px] font-bold text-ink">{baru ? 'Selesai' : 'Kembali'}</button>
        </div>
        {n.status === 'titip' && (
          <button type="button" onClick={() => { if (confirm('Hapus nota titip ini? Barangnya dianggap tidak jadi dititip.')) coba(async () => { await hapusNotaTitip(notaId); nav.kembali(); }); }}
            className="h-10 border-0 bg-transparent text-[13px] font-bold text-bad-ink">Hapus nota titip</button>
        )}
        {n.status === 'ditagih' && !n.saldoAwal && (
          <button type="button" onClick={() => { if (confirm('Batalkan penagihan? Hitungan, pembayaran, dan titipan berikutnya dari penagihan ini dihapus, nota kembali "belum ditagih".')) coba(() => batalTagih(notaId)); }}
            className="h-10 border-0 bg-transparent text-[13px] font-bold text-bad-ink">Batalkan penagihan (salah hitung)</button>
        )}
      </div>

      {lembar === 'bayar' && <LembarBayar n={n} sisa={sisa} tutup={() => setLembar(undefined)} />}
      {lembar === 'tempo' && <LembarTempo n={n} siklus={siklus} tutup={() => setLembar(undefined)} />}
      {lembar === 'tagih' && <LembarTagih n={n} siklus={siklus} tutup={() => setLembar(undefined)} />}
      {lembar === 'catatan' && <LembarCatatan n={n} tutup={() => setLembar(undefined)} />}
    </div>
  );
}

function Lembar({ judul, tutup, children }: { judul: string; tutup: () => void; children: ReactNode }) {
  return (
    <Lapisan tutup={tutup}>
      <section role="dialog" aria-label={judul} className="pb-safe relative flex max-h-[88%] flex-col gap-3 overflow-y-auto rounded-t-3xl bg-card px-5 pb-5 pt-5">
        <h2 className="text-[19px] font-extrabold">{judul}</h2>
        {children}
      </section>
    </Lapisan>
  );
}

function LembarBayar({ n, sisa, tutup }: { n: TNota; sisa: number; tutup: () => void }) {
  const [jumlah, setJumlah] = useState(sisa);
  const [metode, setMetode] = useState<'tunai' | 'transfer'>('tunai');
  const [galat, setGalat] = useState('');
  return (
    <Lembar judul={sisa > 0 ? 'Catat pembayaran' : 'Riwayat bayar'} tutup={tutup}>
      {sisa > 0 && (
        <>
          <p className="text-[13.5px] text-sub">Sisa nota ini <b className="text-ink">{rp(sisa)}</b></p>
          <div className="flex items-end gap-2">
            <label className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="text-[12.5px] font-semibold text-sub">Uang diterima</span>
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
          <p className="text-[12.5px] text-sub">{jumlah >= sisa ? 'Nota jadi LUNAS dan toko tidak lagi dinilai telat bayar.' : `Sisa setelah ini ${rp(sisa - jumlah)}.`}</p>
          <button type="button" disabled={jumlah <= 0} onClick={() => { segarkanTokenDrive(); void catatBayarNota(n.id!, jumlah, metode).then(tutup, (e: unknown) => setGalat(e instanceof Error ? e.message : 'Gagal')); }}
            className="h-12 rounded-xl border-0 bg-accent text-[15px] font-bold text-white disabled:opacity-40">Simpan pembayaran</button>
        </>
      )}
      {n.pembayaran.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <p className="text-[13px] font-bold">Pembayaran tercatat</p>
          {n.pembayaran.map((p, i) => (
            <div key={i} className="flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2">
              <span className="text-[13px]">{waktuLengkap(p.waktu)} · {p.metode}<br /><b>{rp(p.jumlah)}</b></span>
              <button type="button" onClick={() => { if (confirm('Batalkan pembayaran ini? Sisa nota dikembalikan.')) void batalBayarNota(n.id!, i).catch((e: unknown) => setGalat(e instanceof Error ? e.message : 'Gagal')); }}
                className="h-9 flex-none rounded-lg border border-edge bg-card px-3 text-[12.5px] font-bold text-bad-ink">Batalkan</button>
            </div>
          ))}
        </div>
      )}
      {galat && <p className="rounded-xl bg-bad-soft p-3 text-[13px] text-bad-ink">{galat}</p>}
      <button type="button" onClick={tutup} className="h-12 rounded-xl border border-edge bg-card text-[14px] font-bold text-ink">Tutup</button>
    </Lembar>
  );
}

function LembarTempo({ n, siklus, tutup }: { n: TNota; siklus: number; tutup: () => void }) {
  const [tempo, setTempo] = useState(n.jatuhTempo ?? akhirHari(Date.now() + siklus * DAY));
  return (
    <Lembar judul="Bayar paling lambat" tutup={tutup}>
      <p className="text-[13px] text-sub">Toko dinilai telat bayar mulai sehari setelah tanggal ini.</p>
      <PilihTempo nilai={tempo} onUbah={setTempo} siklusHari={siklus} />
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={tutup} className="h-12 rounded-xl border border-edge bg-card text-[14px] font-bold text-ink">Batal</button>
        <button type="button" onClick={() => { segarkanTokenDrive(); void ubahTempoNota(n.id!, tempo).then(tutup); }} className="h-12 rounded-xl border-0 bg-accent text-[14px] font-bold text-white">Simpan</button>
      </div>
    </Lembar>
  );
}

function LembarTagih({ n, siklus, tutup }: { n: TNota; siklus: number; tutup: () => void }) {
  const [tgl, setTgl] = useState(tanggalTagihNota(n, siklus));
  return (
    <Lembar judul="Kapan datang menagih?" tutup={tutup}>
      <p className="text-[13px] text-sub">Toko masuk jadwal <b>Hari ini</b> di Beranda pada tanggal ini. Tercetak di nota.</p>
      <PilihTempo nilai={tgl} onUbah={setTgl} siklusHari={siklus} mulai={Date.now()} hari={[1, 3, 7, 14]} label="Tanggal tagih" />
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={tutup} className="h-12 rounded-xl border border-edge bg-card text-[14px] font-bold text-ink">Batal</button>
        <button type="button" onClick={() => { segarkanTokenDrive(); void ubahTanggalTagih(n.id!, tgl).then(tutup); }} className="h-12 rounded-xl border-0 bg-accent text-[14px] font-bold text-white">Simpan</button>
      </div>
    </Lembar>
  );
}

function LembarCatatan({ n, tutup }: { n: TNota; tutup: () => void }) {
  const [teks, setTeks] = useState(n.catatan ?? '');
  return (
    <Lembar judul="Catatan di nota" tutup={tutup}>
      <p className="-mt-1 text-[13px] text-sub">Ikut tercetak di nota dan dibaca pemilik toko. Kosongkan untuk menghapus.</p>
      <textarea rows={4} value={teks} onChange={(e) => setTeks(e.target.value)} autoFocus placeholder="Mis. sisa dibayar tanggal 28"
        className="box-border w-full resize-y rounded-xl border border-edge bg-card px-3.5 py-3 text-[15px] leading-relaxed text-ink" />
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={tutup} className="h-12 rounded-xl border border-edge bg-card text-[14px] font-bold text-ink">Batal</button>
        <button type="button" onClick={() => { segarkanTokenDrive(); void ubahCatatanNotaTitip(n.id!, teks).then(tutup); }} className="h-12 rounded-xl border-0 bg-accent text-[14px] font-bold text-white">Simpan</button>
      </div>
    </Lembar>
  );
}
