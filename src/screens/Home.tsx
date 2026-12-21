import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, isiDataContoh, jadwalBerikut, type Toko } from '../lib/db';
import { akhirHari, DAY, hariPanjang, hariPendek, jam, jarakMeter, km, rp, rpJt, sapaan } from '../lib/format';
import { cadangkanKeDriveSekarang, driveBisa, useDrive } from '../lib/drive';
import { labelStatus, statusToko, telatHari, WARNA } from '../lib/status';
import { useSettings } from '../lib/settings';
import { useNav } from '../lib/nav';
import { usePosisi } from '../lib/posisi';
import { Dot, Icon, Kosong, Pill } from '../components/ui';
import { BelumMasukToko } from '../components/Rekaman';

export function tokoJadwalHariIni(semua: Toko[], now = Date.now()): Toko[] {
  const batas = akhirHari(now);
  return semua.filter((t) => t.aktif && (jadwalBerikut(t) ?? Infinity) <= batas);
}

export default function Home() {
  const nav = useNav();
  const s = useSettings();
  const drv = useDrive();
  const { pos } = usePosisi();
  const semua = useLiveQuery(() => db.toko.toArray(), []);
  const nProduk = useLiveQuery(async () => (await db.produk.toArray()).filter((p) => p.aktif).length, []);
  const [semuaBaris, setSemuaBaris] = useState(false);
  const now = Date.now();

  const { hari, tagihanHari, lewat, lewatNilai, stokNilai, stokToko } = useMemo(() => {
    const aktif = (semua ?? []).filter((t) => t.aktif);
    const jarak = (t: Toko) => (pos ? jarakMeter(pos, t) : 0);
    const hari = tokoJadwalHariIni(aktif, now).sort((a, b) => (pos ? jarak(a) - jarak(b) : (jadwalBerikut(a) ?? 0) - (jadwalBerikut(b) ?? 0)));
    const perkiraan = (t: Toko) => t.piutang + Math.round(t.stokNilai * (t.lakuTerakhir ?? 0.5));
    const lewatList = aktif.filter((t) => telatHari(t, now) > 0);
    return {
      hari,
      tagihanHari: hari.reduce((a, t) => a + perkiraan(t), 0),
      lewat: lewatList.length,
      lewatNilai: lewatList.reduce((a, t) => a + t.piutang, 0),
      stokNilai: aktif.reduce((a, t) => a + t.stokNilai, 0),
      stokToko: aktif.filter((t) => t.stokQty > 0).length,
    };
  }, [semua, pos, now]);

  const perkiraan = (t: Toko) => t.piutang + Math.round(t.stokNilai * (t.lakuTerakhir ?? 0.5));
  const tampil = semuaBaris ? hari : hari.slice(0, 3);
  const tentu = (t: Toko) => (pos ? `${km(jarakMeter(pos, t))}` : '');
  const waktuCad = (w: number) => `${hariPendek(w)} ${jam(w)}`;
  const lamaCad = !s.lastBackup || now - s.lastBackup > 3 * DAY;
  const viaDrive = s.driveTerhubung && driveBisa();
  const cadangan = viaDrive
    ? drv.sibuk ? 'Mencadangkan ke Drive…'
      : drv.tertunda ? 'Cadangan Drive menunggu · ketuk'
        : s.driveTerakhir ? `Tersimpan di Drive · ${waktuCad(s.driveTerakhir)}` : 'Drive terhubung'
    : s.lastBackup ? `Cadangan terakhir · ${waktuCad(s.lastBackup)}` : 'Belum ada cadangan';
  const cadAman = viaDrive ? !drv.tertunda : !lamaCad;

  return (
    <div className="flex flex-col gap-3.5 px-5 pb-24 pt-5">
      <header className="pt-safe flex flex-col gap-2.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <p className="text-[13px] font-semibold text-sub">{hariPanjang(now)}</p>
            <h1 className="text-[24px] font-extrabold tracking-[-0.02em]">{sapaan(now)}{s.nama ? `, ${s.nama}` : ''}</h1>
          </div>
          <div aria-hidden="true" className="flex size-11 flex-none items-center justify-center rounded-full bg-accent-soft text-[16px] font-extrabold text-accent">{(s.nama || 'I')[0].toUpperCase()}</div>
        </div>
        <button type="button" onClick={() => { if (viaDrive && drv.tertunda && !drv.sibuk) void cadangkanKeDriveSekarang(); else nav.tab('akun'); }}
          className={`inline-flex items-center gap-1.5 self-start rounded-full border bg-card px-2.5 py-1.5 text-[12px] font-semibold text-sub ${cadAman ? 'border-line' : 'border-warn-line'}`}>
          <span className={cadAman ? 'text-ok-ink' : 'text-warn-ink'}><Icon n="cloud" /></span>
          <span>{cadangan}</span>
        </button>
      </header>

      <BelumMasukToko />

      {semua && semua.filter((t) => t.aktif).length === 0 ? (
        <Kosong judul="Belum ada toko" isi="Mulai dengan memotret toko pertama. Lokasinya tercatat otomatis. Isi juga daftar produk di menu Akun.">
          <button type="button" onClick={() => nav.buka({ n: 'tokoBaru' })} className="h-12 rounded-xl border-0 bg-accent text-[14px] font-bold text-white">Foto toko pertama</button>
          <button type="button" onClick={() => void isiDataContoh(pos ?? { lat: -8.0654, lng: 111.9025 })} className="h-12 rounded-xl border border-edge bg-card text-[14px] font-bold">Isi data contoh untuk mencoba</button>
        </Kosong>
      ) : (
        <>
          <section className="relative flex flex-col gap-3 overflow-hidden rounded-[20px] p-4 text-white"
            style={{ background: 'linear-gradient(135deg, var(--accent), color-mix(in srgb, var(--accent) 62%, black))' }}>
            {/* garis lengkung jingga, mengikuti logo */}
            <svg aria-hidden="true" viewBox="0 0 200 60" preserveAspectRatio="none" className="pointer-events-none absolute -bottom-1 right-0 h-14 w-3/4 opacity-80">
              <path d="M0 52 C 70 44, 140 34, 196 6" fill="none" stroke="#F59E0B" strokeWidth="3" strokeLinecap="round" />
            </svg>
            <div className="flex flex-col gap-0.5">
              <p className="text-[13px] font-semibold">Perkiraan tagihan hari ini · {hari.length} toko</p>
              <p className="text-[30px] font-extrabold tracking-[-0.02em]">{rp(tagihanHari)}</p>
            </div>
            <button type="button" onClick={() => nav.tab('peta', undefined)} className="inline-flex h-11 items-center gap-2 self-start rounded-xl border-0 bg-card px-4 text-[14px] font-bold text-accent">
              <Icon n="map" /> <span>Lihat rute di peta</span>
            </button>
          </section>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5 rounded-2xl border border-line bg-card p-3.5">
              <div className="flex size-8 items-center justify-center rounded-[10px] bg-bad-soft text-bad-ink"><Icon n="alert" w={2.2} /></div>
              <p className="text-[12.5px] font-semibold text-sub">Lewat jatuh tempo</p>
              <p className="text-[17px] font-extrabold text-bad-ink">{rp(lewatNilai)}</p>
              <p className="text-[12px] text-mute">di {lewat} toko</p>
            </div>
            <div className="flex flex-col gap-1.5 rounded-2xl border border-line bg-card p-3.5">
              <div className="flex size-8 items-center justify-center rounded-[10px] bg-accent-soft text-accent"><Icon n="store" /></div>
              <p className="text-[12.5px] font-semibold text-sub">Barang di toko</p>
              <p className="text-[17px] font-extrabold">{rpJt(stokNilai)}</p>
              <p className="text-[12px] text-mute">di {stokToko} toko</p>
            </div>
          </div>

          <section className="flex flex-col gap-2.5">
            <div className="flex items-baseline justify-between">
              <h2 className="text-[17px] font-bold">Kunjungan hari ini</h2>
              <p className="text-[13px] font-semibold text-sub">{hari.length} toko</p>
            </div>
            {hari.length === 0 ? (
              <div className="rounded-2xl border border-line bg-card p-4 text-[13.5px] text-sub">
                Tidak ada toko yang jatuh jadwal hari ini. Semua toko ada di tab Peta atau Toko.
                {nProduk === 0 && <span className="mt-2 block font-semibold text-warn-ink">Daftar produk masih kosong. Isi dulu di menu Akun.</span>}
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-line bg-card">
                {tampil.map((t, i) => {
                  const st = labelStatus(t, now);
                  const sub = [t.pemilik, tentu(t), i === 0 ? 'berikutnya' : ''].filter(Boolean).join(' · ');
                  return (
                    <div key={t.id} className={i > 0 ? 'border-t border-line2' : ''}>
                      <button type="button" onClick={() => nav.buka({ n: 'detailToko', tokoId: t.id! })} className="flex w-full items-center gap-3 border-0 bg-transparent px-3.5 py-3 text-left">
                        <Dot warna={WARNA[statusToko(t, now)]} />
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <p className="truncate text-[15px] font-bold">{t.nama}</p>
                          <p className="truncate text-[12.5px] text-mute">{sub}</p>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <p className="text-[14px] font-bold">{rp(perkiraan(t))}</p>
                          <Pill bg={st.bg} fg={st.fg}>{st.teks}</Pill>
                        </div>
                      </button>
                      {i === 0 && (
                        <div className="px-3.5 pb-3.5">
                          <button type="button" onClick={() => nav.buka({ n: 'kunjungan', tokoId: t.id! })} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border-0 bg-accent text-[15px] font-bold text-white">
                            <span>Mulai kunjungan</span><Icon n="next" w={2.2} />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
                {hari.length > 3 && (
                  <button type="button" onClick={() => setSemuaBaris(!semuaBaris)} className="h-11 w-full border-0 border-t border-line2 bg-card text-[14px] font-bold text-accent">
                    {semuaBaris ? 'Ringkas' : `Lihat ${hari.length - 3} toko lainnya`}
                  </button>
                )}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
