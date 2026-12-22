import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, isiDataContoh, jadwalBerikut, siklusToko, type Toko } from '../lib/db';
import { akhirHari, DAY, hariPanjang, hariPendek, jam, jarakMeter, km, rp, rpJt, sapaan } from '../lib/format';
import { cadangkanKeDriveSekarang, driveBisa, useDrive } from '../lib/drive';
import { labelStatus, statusToko, telatHari, WARNA } from '../lib/status';
import { useSettings } from '../lib/settings';
import { useNav } from '../lib/nav';
import { usePosisi } from '../lib/posisi';
import { kejadianOmset, ringkasPeriode } from '../lib/omset';
import { agendaNota, aktivitasHariIni, hariTerlewat, kelompokHari, sisaNota, type AgendaNota, type Hari, type Nota } from '../lib/nota';
import { Dot, Icon, Kosong, Pill } from '../components/ui';
import { BelumMasukToko } from '../components/Rekaman';
import { TombolAksiToko } from '../components/NotaToko';
import { latarHariIni, TandaHariIni } from '../components/TandaHariIni';

/** Toko untuk hari ini: yang dijadwalkan, ditambah yang sudah dikerjakan hari ini (supaya tandanya tetap terlihat). */
export function tokoJadwalHariIni(semua: Toko[], notas: Nota[], now = Date.now()): Toko[] {
  const batas = akhirHari(now), sudah = aktivitasHariIni(notas, now);
  return semua.filter((t) => t.aktif && (sudah.has(t.id!) || (jadwalBerikut(t) ?? Infinity) <= batas));
}

type Alasan = AgendaNota | { jenis: 'rencana'; tanggal: number; nilai: 0; catatan?: string };
interface BarisJadwal { t: Toko; jadwal: number; alasan: Alasan[] }

/** Toko aktif yang dijadwalkan hari ini (termasuk yang terlewat), besok, dan lusa, beserta alasannya. */
export function jadwalTigaHari(semua: Toko[], notas: Nota[], now = Date.now()): Record<Hari, BarisJadwal[]> {
  const hasil: Record<Hari, BarisJadwal[]> = { hariIni: [], besok: [], lusa: [] };
  const sudah = aktivitasHariIni(notas, now);
  for (const t of semua) {
    if (!t.aktif) continue;
    // toko yang sudah dikerjakan hari ini tetap tampil di "Hari ini" walau jadwal berikutnya sudah bergeser
    if (sudah.has(t.id!) && kelompokHari(jadwalBerikut(t) ?? Infinity, now) !== 'hariIni') {
      const sisaHariIni = notas.filter((n) => n.tokoId === t.id)
        .map((n) => agendaNota(n, siklusToko(t))).filter((a): a is AgendaNota => !!a && a.tanggal <= akhirHari(now));
      hasil.hariIni.push({ t, jadwal: now, alasan: sisaHariIni });
    }
    const jadwal = jadwalBerikut(t);
    if (jadwal === undefined) continue;
    const k = kelompokHari(jadwal, now);
    if (!k) continue;
    // semua alasan datang sampai akhir hari kelompoknya (mis. Hari ini: sisa bayar yang terlewat + titipan yang ditagih hari ini)
    const akhirIni = akhirHari(now), akhirBesok = akhirHari(akhirIni + 1);
    const batas = k === 'hariIni' ? akhirIni : k === 'besok' ? akhirBesok : akhirHari(akhirBesok + 1);
    const alasan = notas.filter((n) => n.tokoId === t.id)
      .map((n) => agendaNota(n, siklusToko(t))).filter((a): a is AgendaNota => !!a && a.tanggal <= batas) as Alasan[];
    if (t.rencana && t.rencana.tanggal <= batas) alasan.push({ jenis: 'rencana', tanggal: t.rencana.tanggal, nilai: 0, catatan: t.rencana.catatan });
    alasan.sort((a, b) => a.tanggal - b.tanggal);
    hasil[k].push({ t, jadwal, alasan });
  }
  return hasil;
}

const LABEL_HARI: Record<Hari, string> = { hariIni: 'Hari ini', besok: 'Besok', lusa: 'Lusa' };

export default function Home() {
  const nav = useNav();
  const s = useSettings();
  const drv = useDrive();
  const { pos } = usePosisi();
  const semua = useLiveQuery(() => db.toko.toArray(), []);
  const notas = useLiveQuery(() => db.nota.toArray(), []);
  const nProduk = useLiveQuery(async () => (await db.produk.toArray()).filter((p) => p.aktif).length, []);
  const lamaOmset = useLiveQuery(async () => ({ kunjungan: await db.kunjungan.where('waktu').aboveOrEqual(akhirHari(Date.now()) - 2 * DAY).toArray(), bayar: await db.bayar.where('waktu').aboveOrEqual(akhirHari(Date.now()) - 2 * DAY).toArray() }), []);
  const [tab, setTab] = useState<Hari>('hariIni');
  const [semuaBaris, setSemuaBaris] = useState(false);
  const now = Date.now();

  const perkiraan = (t: Toko) => t.piutang + Math.round((t.stokNilai * (t.lakuTerakhir ?? 0.5)) / 500) * 500;
  const { grup, sudah, jmlSudah, tagihanHari, lewat, lewatNilai, stokNilai, stokToko } = useMemo(() => {
    const aktif = (semua ?? []).filter((t) => t.aktif);
    const jarak = (t: Toko) => (pos ? jarakMeter(pos, t) : 0);
    const grup = jadwalTigaHari(aktif, notas ?? [], now);
    const sudah = aktivitasHariIni(notas ?? [], now);
    for (const k of Object.keys(grup) as Hari[]) grup[k].sort((a, b) => (pos && k === 'hariIni' ? jarak(a.t) - jarak(b.t) : a.jadwal - b.jadwal));
    // yang belum dikerjakan di atas, yang sudah di bawah
    grup.hariIni.sort((a, b) => Number(sudah.has(a.t.id!)) - Number(sudah.has(b.t.id!)));
    const lewatList = aktif.filter((t) => telatHari(t, now) > 0);
    return {
      grup, sudah,
      jmlSudah: grup.hariIni.filter((b) => sudah.has(b.t.id!)).length,
      tagihanHari: grup.hariIni.filter((b) => !sudah.has(b.t.id!)).reduce((a, b) => a + perkiraan(b.t), 0),
      lewat: lewatList.length,
      // sama dengan total di layar "Lewat jatuh tempo": hanya sisa nota yang sudah lewat jatuh temponya
      lewatNilai: (notas ?? []).filter((n) => aktif.some((t) => t.id === n.tokoId) && sisaNota(n) > 0 && n.jatuhTempo !== undefined && n.jatuhTempo < now).reduce((a, n) => a + sisaNota(n), 0),
      stokNilai: aktif.reduce((a, t) => a + t.stokNilai, 0),
      stokToko: aktif.filter((t) => t.stokQty > 0).length,
    };
  }, [semua, notas, pos, now]);

  const daftar = grup[tab];
  const tampil = semuaBaris ? daftar : daftar.slice(0, 4);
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
  const teksAlasan = (b: BarisJadwal) => {
    const bagian = b.alasan.map((a) => ('catatan' in a || a.jenis === 'rencana' ? `Rencana${'catatan' in a && a.catatan ? `: ${a.catatan}` : ' kunjungan'}` : a.jenis === 'tagih' ? `Tagih titipan ${rp(a.nilai)}` : `Sisa bayar ${rp(a.nilai)}`));
    return bagian.length ? bagian.join(' · ') : 'Kunjungan rutin';
  };

  return (
    <div className="flex flex-col gap-3.5 px-5 pb-24 pt-5">
      <header className="pt-safe flex flex-col gap-2.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <p className="text-[13px] font-semibold text-sub">{hariPanjang(now)}</p>
            <h1 className="text-[24px] font-extrabold tracking-[-0.02em]">{sapaan(now)}{s.nama ? `, ${s.nama}` : ''}</h1>
          </div>
          <button type="button" aria-label="Buka profil" onClick={() => nav.tab('akun')} className="flex size-11 flex-none items-center justify-center overflow-hidden rounded-full border-0 bg-accent-soft p-0 text-[16px] font-extrabold text-accent">{s.fotoProfil ? <img src={s.fotoProfil} alt="" className="size-full object-cover" /> : (s.nama || 'I')[0].toUpperCase()}</button>
        </div>
        <button type="button" onClick={() => { if (viaDrive && drv.tertunda && !drv.sibuk) void cadangkanKeDriveSekarang(); else nav.tab('atur'); }}
          className={`inline-flex items-center gap-1.5 self-start rounded-full border bg-card px-2.5 py-1.5 text-[12px] font-semibold text-sub ${cadAman ? 'border-line' : 'border-warn-line'}`}>
          <span className={cadAman ? 'text-ok-ink' : 'text-warn-ink'}><Icon n="cloud" /></span>
          <span>{cadangan}</span>
        </button>
      </header>

      <BelumMasukToko />

      {semua && semua.filter((t) => t.aktif).length === 0 ? (
        <Kosong judul="Belum ada toko" isi="Mulai dengan memotret toko pertama. Lokasinya tercatat otomatis. Isi juga daftar produk di menu Pengaturan.">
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
              <p className="text-[13px] font-semibold">Perkiraan tagihan hari ini · {grup.hariIni.length - jmlSudah} toko belum</p>
              <p className="text-[30px] font-extrabold tracking-[-0.02em]">{rp(tagihanHari)}</p>
            </div>
            <button type="button" onClick={() => nav.tab('peta', undefined)} className="inline-flex h-11 items-center gap-2 self-start rounded-xl border-0 bg-card px-4 text-[14px] font-bold text-accent">
              <Icon n="map" /> <span>Lihat rute di peta</span>
            </button>
          </section>

          {(() => {
            const [ini, kemarin] = ringkasPeriode(kejadianOmset(notas ?? [], lamaOmset ?? {}), 'hari', 2, now);
            return (
              <button type="button" onClick={() => nav.buka({ n: 'omset' })} className="flex items-center gap-3 rounded-2xl border border-line bg-card p-3.5 text-left text-ink">
                <div className="flex size-10 flex-none items-center justify-center rounded-xl bg-ok-soft text-ok-ink"><span className="text-[15px] font-extrabold">Rp</span></div>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <p className="text-[12.5px] font-semibold text-sub">Omset hari ini</p>
                  <p className="text-[19px] font-extrabold leading-tight">{rp(ini.jual)}</p>
                  <p className="truncate text-[12px] text-sub">Uang masuk {rp(ini.masuk)} · kemarin {rp(kemarin.jual)}</p>
                </div>
                <span className="flex flex-none items-center gap-0.5 text-[12.5px] font-bold text-accent">Riwayat <Icon n="next" s={16} /></span>
              </button>
            );
          })()}
          <div className="grid grid-cols-2 gap-3">
            <button type="button" onClick={() => nav.buka({ n: 'ringkasan', jenis: 'telat' })} className="flex flex-col items-start gap-1.5 rounded-2xl border border-line bg-card p-3.5 text-left text-ink">
              <div className="flex w-full items-center justify-between"><div className="flex size-8 items-center justify-center rounded-[10px] bg-bad-soft text-bad-ink"><Icon n="alert" w={2.2} /></div><span className="text-sub"><Icon n="next" s={18} /></span></div>
              <p className="text-[12.5px] font-semibold text-sub">Lewat jatuh tempo</p>
              <p className="text-[17px] font-extrabold text-bad-ink">{rp(lewatNilai)}</p>
              <p className="text-[12px] text-mute">di {lewat} toko</p>
            </button>
            <button type="button" onClick={() => nav.buka({ n: 'ringkasan', jenis: 'titip' })} className="flex flex-col items-start gap-1.5 rounded-2xl border border-line bg-card p-3.5 text-left text-ink">
              <div className="flex w-full items-center justify-between"><div className="flex size-8 items-center justify-center rounded-[10px] bg-accent-soft text-accent"><Icon n="store" /></div><span className="text-sub"><Icon n="next" s={18} /></span></div>
              <p className="text-[12.5px] font-semibold text-sub">Barang di toko</p>
              <p className="text-[17px] font-extrabold">{rpJt(stokNilai)}</p>
              <p className="text-[12px] text-mute">di {stokToko} toko · belum ditagih</p>
            </button>
          </div>

          <section className="flex flex-col gap-2.5">
            <h2 className="text-[17px] font-bold">Jadwal kunjungan</h2>
            <div role="tablist" aria-label="Hari" className="grid grid-cols-3 gap-1 rounded-xl bg-field p-1">
              {(['hariIni', 'besok', 'lusa'] as Hari[]).map((k) => (
                <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setSemuaBaris(false); }}
                  className={`h-10 rounded-lg border-0 text-[13.5px] font-bold ${tab === k ? 'bg-card text-ink shadow-[0_1px_3px_rgba(15,23,42,0.12)]' : 'bg-transparent text-sub'}`}>
                  {LABEL_HARI[k]} <span className={tab === k ? 'text-accent' : ''}>{grup[k].length}</span>
                </button>
              ))}
            </div>
            {tab === 'hariIni' && daftar.length > 0 && (
              <div className="grid grid-cols-2 gap-2">
                <p className="rounded-xl bg-[#15803D] px-3 py-2 text-[13px] font-extrabold text-white">✓ Sudah: {jmlSudah} toko</p>
                <p className="rounded-xl bg-[#F59E0B] px-3 py-2 text-[13px] font-extrabold text-[#451A03]">Belum: {daftar.length - jmlSudah} toko</p>
              </div>
            )}
            {daftar.length === 0 ? (
              <div className="rounded-2xl border border-line bg-card p-4 text-[13.5px] text-sub">
                {tab === 'hariIni' ? 'Tidak ada toko yang dijadwalkan hari ini.' : `Belum ada toko yang dijadwalkan ${LABEL_HARI[tab].toLowerCase()} (${hariPendek(akhirHari(now + (tab === 'besok' ? 1 : 2) * DAY))}).`}
                {' '}Jadwal dibuat dari tanggal tagih di nota titip, jatuh tempo bayar, atau tombol <b>Jadwalkan kunjungan</b> di halaman toko.
                {nProduk === 0 && <span className="mt-2 block font-semibold text-warn-ink">Daftar produk masih kosong. Isi dulu di menu Pengaturan.</span>}
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-line bg-card">
                {tampil.map((b, i) => {
                  const { t } = b;
                  const st = labelStatus(t, now);
                  const lw = hariTerlewat(b.jadwal, now);
                  const sub = [t.pemilik, tentu(t)].filter(Boolean).join(' · ');
                  const h = tab === 'hariIni' ? sudah.get(t.id!) : undefined;
                  const hasilHari = h && (h.jenis === 'dititip' ? `Titip barang ${rp(h.titip)}`
                    : h.uang > 0 ? `Diterima ${rp(h.uang)}${h.tagihan ? ` dari tagihan ${rp(h.tagihan)}` : ''}`
                      : h.tagihan > 0 ? `Tagihan ${rp(h.tagihan)} · belum dibayar` : 'Belum ada yang laku');
                  return (
                    <div key={t.id} className={i > 0 ? 'border-t border-line2' : ''}>
                      <button type="button" onClick={() => nav.buka({ n: 'detailToko', tokoId: t.id! })} className={`flex w-full items-center gap-3 border-0 px-3.5 py-3 text-left text-ink ${latarHariIni(h)}`}>
                        <Dot warna={WARNA[statusToko(t, now)]} />
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <p className="truncate text-[15px] font-bold">{t.nama}</p>
                          <p className="truncate text-[12.5px] text-sub">{hasilHari ?? teksAlasan(b)}</p>
                          {h && b.alasan.length > 0 && <p className="truncate text-[12px] font-bold text-warn-ink">Masih ada: {teksAlasan(b)}</p>}
                          {(sub || (lw > 0 && !h)) && <p className="truncate text-[12px] text-mute">{lw > 0 && !h && <b className="text-bad-ink">Terlewat {lw} hari · </b>}{sub}</p>}
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          {tab === 'hariIni' && <TandaHariIni h={h} jadwal />}
                          {!h && perkiraan(t) > 0 && <p className="text-[14px] font-bold">{rp(perkiraan(t))}</p>}
                          <Pill bg={st.bg} fg={st.fg}>{st.teks}</Pill>
                        </div>
                      </button>
                      {i === 0 && tab === 'hariIni' && !h && (
                        <div className="px-3.5 pb-3.5">
                          <TombolAksiToko tokoId={t.id!} tinggi={44} />
                        </div>
                      )}
                    </div>
                  );
                })}
                {daftar.length > 4 && (
                  <button type="button" onClick={() => setSemuaBaris(!semuaBaris)} className="h-11 w-full border-0 border-t border-line2 bg-card text-[14px] font-bold text-accent">
                    {semuaBaris ? 'Ringkas' : `Lihat ${daftar.length - 4} toko lainnya`}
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
