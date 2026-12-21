import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Rekaman } from '../lib/db';
import { jarakMeter, km, waktuLengkap } from '../lib/format';
import { useNav } from '../lib/nav';
import { usePosisi } from '../lib/posisi';
import { perekamAsli } from '../lib/perekam';
import { BATAS_GEMINI_MS, kirimKeGemini } from '../lib/gemini';
import { berhentiRekam, durasiMs, format, hapusGalat, jedaRekam, lanjutRekam, mulaiRekam, useRekam } from '../lib/rekamStatus';
import { bukaPilihToko, buangItem, masukkanKeToko, tutupPilihToko, useMenunggu } from '../lib/pilihToko';
import { Icon, Lapisan, useBlobUrl } from './ui';
import { LembarCatatan } from './Catatan';

function useDetik(aktif = true) {
  const [n, setN] = useState(Date.now());
  useEffect(() => {
    if (!aktif) return;
    const t = setInterval(() => setN(Date.now()), 500);
    return () => clearInterval(t);
  }, [aktif]);
  return n;
}

/* ---------- Tombol + ---------- */

let sembunyi = false;
const subsSembunyi = new Set<() => void>();
/** Layar lain (mis. kartu toko di peta) bisa menyembunyikan tombol + supaya tidak menutupi isi. */
export function setSembunyiTambah(v: boolean) { sembunyi = v; subsSembunyi.forEach((f) => f()); }
const useSembunyi = () => useSyncExternalStore((f) => { subsSembunyi.add(f); return () => subsSembunyi.delete(f); }, () => sembunyi);

export function TombolTambah() {
  const nav = useNav();
  const r = useRekam();
  const tersembunyi = useSembunyi();
  const [menu, setMenu] = useState(false);
  const [lembar, setLembar] = useState(false);
  const [catatan, setCatatan] = useState(false);
  const merekam = r.status !== 'idle';
  if (tersembunyi && !menu && !lembar && !catatan) return null;

  const aksi = 'flex items-center gap-3 self-end rounded-full border-0 bg-card py-2 pl-2 pr-4 text-[14.5px] font-bold text-ink shadow-[0_4px_14px_rgba(15,23,42,0.25)]';
  return (
    <>
      {menu && (
        <Lapisan tutup={() => setMenu(false)} bawah={false} z="z-[1050]">
          <div className="pointer-events-none absolute bottom-[88px] right-4 flex flex-col gap-3 *:pointer-events-auto">
            {merekam ? (
              <button type="button" className={aksi} onClick={() => { setMenu(false); void berhentiRekam(); }}>
                <span className="flex size-10 items-center justify-center rounded-full bg-[#DC2626] text-white"><Icon n="stop" s={20} /></span> Selesai merekam
              </button>
            ) : (
              <button type="button" className={aksi} onClick={() => { setMenu(false); hapusGalat(); setLembar(true); }}>
                <span className="flex size-10 items-center justify-center rounded-full bg-[#DC2626] text-white"><Icon n="mic" s={20} /></span> Mulai merekam
              </button>
            )}
            <button type="button" className={aksi} onClick={() => { setMenu(false); setCatatan(true); }}>
              <span className="flex size-10 items-center justify-center rounded-full bg-[#0F766E] text-white"><Icon n="note" s={20} /></span> Tulis catatan
            </button>
            <button type="button" className={aksi} onClick={() => { setMenu(false); nav.buka({ n: 'tokoBaru' }); }}>
              <span className="flex size-10 items-center justify-center rounded-full bg-accent text-white"><Icon n="camera" s={20} /></span> Tambah toko baru
            </button>
          </div>
        </Lapisan>
      )}
      <button type="button" aria-label={menu ? 'Tutup menu' : 'Tambah'} aria-expanded={menu} onClick={() => setMenu(!menu)}
        className={`absolute bottom-5 right-4 z-[1100] flex size-14 items-center justify-center rounded-full border-0 text-white shadow-[0_6px_16px_rgba(15,23,42,0.35)] ${merekam && !menu ? 'bg-[#DC2626]' : 'bg-accent'}`}>
        <span className={`transition-transform ${menu ? 'rotate-45' : ''}`}><Icon n={merekam && !menu ? 'mic' : 'plus'} s={26} w={2.4} /></span>
      </button>
      {lembar && <LembarMulaiRekam tutup={() => setLembar(false)} />}
      {catatan && <LembarCatatan tutup={() => setCatatan(false)} />}
    </>
  );
}

/** Persetujuan sebelum merekam: orang yang direkam harus tahu. */
function LembarMulaiRekam({ tutup }: { tutup: () => void }) {
  const r = useRekam();
  const [setuju, setSetuju] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const mulai = async () => {
    setSibuk(true);
    await mulaiRekam();
    setSibuk(false);
  };
  useEffect(() => { if (r.status !== 'idle') tutup(); }, [r.status, tutup]);
  return (
    <Lapisan tutup={tutup}>
      <section role="dialog" aria-label="Mulai merekam" className="pb-safe relative flex flex-col gap-3 rounded-t-3xl bg-card px-5 pb-5 pt-5">
        <h2 className="text-[19px] font-extrabold">Mulai merekam</h2>
        <p className="text-[13.5px] leading-relaxed text-sub">Setelah selesai, kamu memilih rekaman ini masuk ke toko mana.</p>
        <p className="rounded-xl bg-field p-3 text-[13px] leading-snug text-sub">
          {perekamAsli()
            ? 'Layar boleh dimatikan. Selama merekam ada notifikasi "Ider sedang merekam".'
            : 'Versi web: rekaman bisa terputus kalau layar mati atau pindah aplikasi. Untuk merekam dengan layar mati, pakai aplikasi APK Ider.'}
        </p>
        <label className="flex items-start gap-3 rounded-xl border border-line p-3 text-[13.5px] leading-snug">
          <input type="checkbox" checked={setuju} onChange={(e) => setSetuju(e.target.checked)} className="mt-0.5 size-5 flex-none accent-[var(--accent)]" />
          <span>Orang yang saya ajak bicara sudah saya beri tahu dan setuju direkam.</span>
        </label>
        {r.galat && <p className="rounded-xl bg-bad-soft p-3 text-[13px] text-bad-ink">{r.galat}</p>}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={tutup} className="h-12 rounded-xl border border-edge bg-card text-[14px] font-bold text-ink">Batal</button>
          <button type="button" disabled={!setuju || sibuk} onClick={() => void mulai()}
            className="flex h-12 items-center justify-center gap-2 rounded-xl border-0 bg-[#DC2626] text-[14px] font-bold text-white disabled:opacity-40"><Icon n="mic" s={18} /> Mulai</button>
        </div>
      </section>
    </Lapisan>
  );
}

/* ---------- Pita merah selama merekam ---------- */

export function PitaRekam() {
  const r = useRekam();
  const now = useDetik(r.status !== 'idle');
  if (r.status === 'idle') return null;
  return (
    <div className="pt-safe flex flex-none items-center gap-2 bg-[#DC2626] px-4 py-2 text-white">
      <span className={`size-2.5 flex-none rounded-full bg-white ${r.status === 'rekam' ? 'animate-pulse' : 'opacity-60'}`} />
      <p className="min-w-0 flex-1 truncate text-[13px] font-bold">{r.status === 'rekam' ? 'Merekam' : 'Dijeda'} · <span className="tabular-nums">{format(durasiMs(r, now))}</span></p>
      <button type="button" aria-label={r.status === 'rekam' ? 'Jeda' : 'Lanjut'} onClick={() => void (r.status === 'rekam' ? jedaRekam() : lanjutRekam())}
        className="flex h-8 items-center justify-center rounded-lg border border-white/50 bg-transparent px-2.5 text-white"><Icon n={r.status === 'rekam' ? 'pause' : 'play'} s={16} /></button>
      <button type="button" onClick={() => void berhentiRekam()} className="h-8 rounded-lg border-0 bg-white px-3 text-[12.5px] font-bold text-[#991B1B]">Selesai</button>
    </div>
  );
}

/** Galat rekaman di luar lembar mulai (mis. gagal menyimpan). */
export function GalatRekam() {
  const r = useRekam();
  if (!r.galat || r.status !== 'idle') return null;
  return (
    <div role="alert" className="absolute inset-x-4 top-4 z-[1300] flex items-start gap-2 rounded-xl bg-bad-soft p-3 text-[13px] text-bad-ink shadow-lg">
      <p className="flex-1">{r.galat}</p>
      <button type="button" aria-label="Tutup" onClick={hapusGalat} className="border-0 bg-transparent p-0 text-bad-ink"><Icon n="x" s={16} /></button>
    </div>
  );
}

/* ---------- Pilih toko untuk rekaman / catatan ---------- */

export function PilihToko() {
  const m = useMenunggu();
  const nav = useNav();
  const { pos } = usePosisi();
  const [q, setQ] = useState('');
  const item = useLiveQuery(async () => {
    if (!m) return undefined;
    if (m.jenis === 'rekaman') { const r = await db.rekaman.get(m.id); return r && { waktu: r.waktu, info: `Rekaman · ${format(r.durasiMs)}` }; }
    const c = await db.catatan.get(m.id);
    return c && { waktu: c.waktu, info: c.teks };
  }, [m?.jenis, m?.id]);
  const toko = useLiveQuery(() => db.toko.toArray(), []);
  const urut = useMemo(() => {
    const k = q.trim().toLowerCase();
    return (toko ?? [])
      .filter((t) => t.aktif && (!k || `${t.nama} ${t.pemilik}`.toLowerCase().includes(k)))
      .map((t) => ({ t, jarak: pos ? jarakMeter(pos, t) : undefined }))
      .sort((a, b) => (a.jarak ?? 0) - (b.jarak ?? 0) || a.t.nama.localeCompare(b.t.nama));
  }, [toko, q, pos]);
  if (!m || !item) return null;
  const tutup = () => { setQ(''); tutupPilihToko(); };
  const nama = m.jenis === 'rekaman' ? 'rekaman' : 'catatan';

  return (
    <Lapisan tutup={tutup}>
      <section role="dialog" aria-label={`Masukkan ${nama} ke toko`} className="pb-safe relative flex max-h-[85%] flex-col gap-3 rounded-t-3xl bg-card px-4 pb-4 pt-5">
        <div className="flex flex-col gap-1 px-1">
          <h2 className="text-[19px] font-extrabold">Masukkan {nama} ke toko mana?</h2>
          <p className="text-[12.5px] font-semibold text-sub">{waktuLengkap(item.waktu)}{pos ? ' · toko terdekat di atas' : ''}</p>
          <p className="line-clamp-2 text-[13.5px] text-ink">{item.info}</p>
        </div>
        <label className="flex h-12 flex-none items-center gap-2 rounded-xl border border-edge px-3">
          <Icon n="search" s={18} />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari toko atau pemilik" aria-label="Cari toko"
            className="min-w-0 flex-1 border-0 bg-transparent text-[15px] text-ink outline-none" />
        </label>
        <div className="min-h-0 flex-1 overflow-y-auto rounded-2xl border border-line">
          {urut.length === 0 && <p className="p-4 text-[13.5px] text-sub">Tidak ada toko yang cocok.</p>}
          {urut.map(({ t, jarak }, i) => (
            <button key={t.id} type="button" onClick={() => { void masukkanKeToko(m, t.id!).then(() => { setQ(''); nav.buka({ n: 'detailToko', tokoId: t.id! }); }); }}
              className={`flex w-full items-center justify-between gap-3 border-0 bg-transparent px-3.5 py-3 text-left ${i ? 'border-t border-line2' : ''}`}>
              <div className="min-w-0">
                <p className="truncate text-[14.5px] font-bold text-ink">{t.nama}</p>
                {t.pemilik && <p className="truncate text-[12.5px] text-mute">{t.pemilik}</p>}
              </div>
              {jarak !== undefined && <span className="flex-none text-[12.5px] font-semibold text-sub">{km(jarak)}</span>}
            </button>
          ))}
        </div>
        <div className="grid flex-none grid-cols-2 gap-2">
          <button type="button" onClick={() => { if (confirm(`Buang ${nama} ini? Tidak bisa dikembalikan.`)) void buangItem(m).then(() => setQ('')); }}
            className="h-12 rounded-xl border border-edge bg-card text-[14px] font-bold text-bad-ink">Buang</button>
          <button type="button" onClick={tutup} className="h-12 rounded-xl border border-edge bg-card text-[14px] font-bold text-ink">Nanti saja</button>
        </div>
      </section>
    </Lapisan>
  );
}

/** Di Beranda: rekaman dan catatan yang belum dimasukkan ke toko. */
export function BelumMasukToko() {
  const m = useMenunggu();
  const data = useLiveQuery(async () => ({
    rekaman: await db.rekaman.where('tokoId').equals(0).sortBy('waktu'),
    catatan: await db.catatan.where('tokoId').equals(0).sortBy('waktu'),
  }), []);
  if (!data || m || (!data.rekaman.length && !data.catatan.length)) return null;
  const bagian = [data.rekaman.length && `${data.rekaman.length} rekaman`, data.catatan.length && `${data.catatan.length} catatan`].filter(Boolean).join(' dan ');
  const pertama = data.rekaman[0] ? { jenis: 'rekaman' as const, id: data.rekaman[0].id! } : { jenis: 'catatan' as const, id: data.catatan[0].id! };
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-warn-line bg-warn-soft px-3.5 py-3 text-warn-ink">
      <Icon n={pertama.jenis === 'rekaman' ? 'mic' : 'note'} s={20} />
      <p className="min-w-0 flex-1 text-[13.5px] font-semibold">{bagian} belum dimasukkan ke toko</p>
      <button type="button" onClick={() => bukaPilihToko(pertama.jenis, pertama.id)} className="h-9 flex-none rounded-lg border-0 bg-card px-3 text-[13px] font-bold text-ink">Pilih toko</button>
    </div>
  );
}

/* ---------- Isi rekaman (dipakai di daftar catatan & rekaman toko) ---------- */

export function IsiRekaman({ r, namaToko }: { r: Rekaman; namaToko: string }) {
  const url = useBlobUrl(r.audio);
  const [pesan, setPesan] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const panjang = r.durasiMs > BATAS_GEMINI_MS;
  const keGemini = async () => {
    setSibuk(true); setPesan('');
    try { setPesan(await kirimKeGemini(r, namaToko)); } catch (e) { setPesan(e instanceof Error ? e.message : 'Gagal mengirim ke Gemini'); }
    setSibuk(false);
  };
  return (
    <div className="flex flex-col gap-2.5">
      {url && <audio controls src={url} className="h-10 w-full" />}
      <button type="button" disabled={sibuk} onClick={() => void keGemini()}
        className="flex h-11 items-center justify-center gap-2 rounded-xl border-0 bg-accent text-[14px] font-bold text-white disabled:opacity-50">
        <Icon n="sparkle" s={18} /> {sibuk ? 'Menyiapkan…' : 'Transkrip dengan Gemini'}
      </button>
      {panjang && <p className="text-[12px] leading-snug text-warn-ink">Lebih dari 10 menit. Gemini versi gratis hanya bisa memproses rekaman sampai 10 menit.</p>}
      {pesan && <p className="rounded-lg bg-accent-soft p-2.5 text-[12.5px] leading-snug">{pesan}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={() => bukaPilihToko('rekaman', r.id!)} className="h-10 flex-1 rounded-lg border border-edge bg-card text-[13px] font-bold text-ink">Pindah toko</button>
        <button type="button" onClick={() => { if (confirm('Hapus rekaman ini? Tidak bisa dikembalikan.')) void db.rekaman.delete(r.id!); }}
          className="h-10 flex-1 rounded-lg border border-edge bg-card text-[13px] font-bold text-bad-ink">Hapus</button>
      </div>
    </div>
  );
}
