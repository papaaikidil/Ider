import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, jadwalBerikut, type Toko } from '../lib/db';
import { nomorWa, rp, hariPendek } from '../lib/format';
import { labelStatus, statusToko, telatHari, WARNA, type Status } from '../lib/status';
import { useSettings } from '../lib/settings';
import { tileAktif, useJenisPeta, useKeadaanPeta } from '../lib/peta';
import { native, type Posisi } from '../lib/perangkat';
import type { StatusLokasi } from '../lib/posisi';
import { PesanPeta, TombolJenisPeta } from '../components/PilihPeta';
import { useNav } from '../lib/nav';
import { usePosisi } from '../lib/posisi';
import { Icon, Pill, useBlobUrl } from '../components/ui';
import { tokoJadwalHariIni } from './Home';
import { aktivitasHariIni, statusKunjungan, type HariIniToko } from '../lib/nota';
import { TANDA, TandaHariIni } from '../components/TandaHariIni';
import { tagihanBulanIni, TombolAksiToko, useNotaToko } from '../components/NotaToko';
import { LembarRencana } from '../components/Rencana';
import { useGeserTutup, useKembaliMenutup } from '../lib/kembali';
import { CatatanTerakhir } from '../components/Catatan';
import { setSembunyiTambah } from '../components/Rekaman';

const SVG: Record<Status, string> = {
  lancar: '<path d="m6 12 4 4 8-8"/>',
  perhatian: '<path d="M12 6v8M12 18.5v.5"/>',
  bermasalah: '<path d="M12 6v8M12 18.5v.5"/>',
  prospek: '<path d="M12 6v12M6 12h12"/>',
};

function ikon(t: Toko, st: Status, hariIni: boolean, pilih: boolean, aksen: string, sudah?: string) {
  const u = pilih ? 40 : 30;
  const stroke = st === 'perhatian' ? '#422006' : '#FFFFFF';
  const ring = sudah ? `0 0 0 4px ${sudah},` : hariIni ? `0 0 0 3px ${aksen},` : '';
  const centang = sudah ? `<i style="position:absolute;top:0;right:0;width:20px;height:20px;border-radius:999px;background:${sudah};border:2px solid #fff;display:flex;align-items:center;justify-content:center"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5 9-10"/></svg></i>` : '';
  const latar = sudah ? sudah : 'rgba(255,255,255,.94)', tinta = sudah ? '#fff' : '#0F172A';
  const nama = t.nama.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  // nama toko selalu tampil di bawah penanda (disembunyikan saat peta diperkecil, lihat kelas .ider-jauh); toko terpilih di atas, lebih menonjol
  const label = pilih
    ? `<div style="position:absolute;bottom:48px;left:50%;transform:translateX(-50%);white-space:nowrap;padding:6px 12px;border-radius:999px;background:#0F172A;color:#fff;font:700 12.5px 'Plus Jakarta Sans Variable',sans-serif;box-shadow:0 2px 8px rgba(15,23,42,.25)">${nama}</div>`
    : `<div class="ider-nama" style="position:absolute;top:40px;left:50%;transform:translateX(-50%);max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:2px 8px;border-radius:8px;background:${latar};color:${tinta};font:700 11.5px 'Plus Jakarta Sans Variable',sans-serif;box-shadow:0 1px 4px rgba(15,23,42,.28);pointer-events:none">${nama}</div>`;
  return L.divIcon({
    className: '', iconSize: [44, 44], iconAnchor: [22, 22],
    html: `<div class="ider-toko" style="position:relative;width:44px;height:44px;display:flex;align-items:center;justify-content:center">${label}<span style="width:${u}px;height:${u}px;border-radius:999px;background:${WARNA[st]};border:3px solid #fff;box-sizing:border-box;box-shadow:${ring}0 2px 6px rgba(15,23,42,.3);display:flex;align-items:center;justify-content:center"><svg width="${u / 2}" height="${u / 2}" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">${SVG[st]}</svg></span>${centang}</div>`,
  });
}

type Filter = 'hari' | 'lewat' | 'semua';

/**
 * Tata nama toko di peta supaya semuanya terbaca:
 * 1. penanda toko yang letaknya (hampir) sama dijajarkan sedikit ke samping, supaya keduanya bisa diketuk;
 * 2. nama yang bertabrakan dengan nama lain atau penanda lain digeser ke bawah (urutan gambar = prioritas).
 */
function rapikanNama(wadah: HTMLElement | null) {
  if (!wadah) return;
  const tabrak = (r: DOMRect, a: DOMRect) => r.left < a.right + 2 && r.right > a.left - 2 && r.top < a.bottom + 1 && r.bottom > a.top - 1;
  // 1. jajarkan penanda yang bertumpuk
  const tanda = [...wadah.querySelectorAll<HTMLElement>('.ider-toko')];
  tanda.forEach((t) => { t.style.transform = ''; });
  const pusat = tanda.map((t) => { const r = t.getBoundingClientRect(); return { t, x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const sudah = new Set<HTMLElement>();
  for (const p of pusat) {
    if (sudah.has(p.t)) continue;
    const grup = pusat.filter((q) => !sudah.has(q.t) && Math.hypot(q.x - p.x, q.y - p.y) < 26);
    grup.forEach((q) => sudah.add(q.t));
    if (grup.length > 1) grup.forEach((q, k) => { q.t.style.transform = `translateX(${(k - (grup.length - 1) / 2) * 30}px)`; });
  }
  // 2. nama: coba posisi di bawah penanda, makin ke bawah bila bertabrakan
  const bulat = [...wadah.querySelectorAll<HTMLElement>('.ider-toko > span')].map((b) => ({ el: b.parentElement, r: b.getBoundingClientRect() }));
  const ada: DOMRect[] = [];
  for (const e of wadah.querySelectorAll<HTMLElement>('.ider-nama')) {
    const milik = e.parentElement;
    let pakai: DOMRect | null = null;
    for (const dy of [0, 20, 40, 60, 80]) {
      e.style.top = `${40 + dy}px`;
      const r = e.getBoundingClientRect();
      if (!r.width) break;
      pakai = r;
      if (!ada.some((a) => tabrak(r, a)) && !bulat.some((b) => b.el !== milik && tabrak(r, b.r))) break;
    }
    if (pakai) ada.push(pakai);
  }
}

export default function Peta({ pilih }: { pilih?: number }) {
  const s = useSettings();
  const [jenis, setJenis] = useJenisPeta();
  const keadaan = useKeadaanPeta(jenis);
  const tl = tileAktif(jenis);
  const { pos, status: statusLokasi, segarkan: cariLokasi } = usePosisi();
  const [mintaPusat, setMintaPusat] = useState(false);
  const diri = useRef<{ titik: L.Marker; lingkar: L.Circle } | null>(null);
  const semua = useLiveQuery(() => db.toko.toArray(), []);
  const [filter, setFilter] = useState<Filter>('hari');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<number | undefined>(pilih);
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const lapis = useRef<L.LayerGroup | null>(null);
  const tile = useRef<L.TileLayer | null>(null);
  const kunci = useRef('');
  const now = Date.now();

  const aktif = useMemo(() => (semua ?? []).filter((t) => t.aktif), [semua]);
  const notas = useLiveQuery(() => db.nota.toArray(), []);
  const sudah = useMemo(() => aktivitasHariIni(notas ?? [], now, semua ?? []), [notas, now, semua]);
  const hariIds = useMemo(() => new Set(tokoJadwalHariIni(aktif, notas ?? [], now).map((t) => t.id)), [aktif, notas, now]);
  const tampil = useMemo(() => {
    const k = q.trim().toLowerCase();
    return aktif.filter((t) => (filter === 'hari' ? hariIds.has(t.id) : filter === 'lewat' ? telatHari(t, now) > 0 : true))
      .filter((t) => !k || t.nama.toLowerCase().includes(k) || t.pemilik.toLowerCase().includes(k));
  }, [aktif, filter, q, hariIds, now]);
  const jumlah = { hari: hariIds.size, lewat: aktif.filter((t) => telatHari(t, now) > 0).length, semua: aktif.length };

  useEffect(() => {
    const m = L.map(el.current!, { zoomControl: false, attributionControl: true }).setView(pos ? [pos.lat, pos.lng] : [-8.0654, 111.9025], 14);
    m.attributionControl.setPrefix(false);
    map.current = m;
    lapis.current = L.layerGroup().addTo(m);
    m.on('click', () => setSel(undefined));
    // nama toko disembunyikan saat peta diperkecil supaya tidak bertumpuk
    const jauh = () => { el.current?.classList.toggle('ider-jauh', m.getZoom() < 13); rapikanNama(el.current); };
    m.on('zoomend', jauh); jauh();
    return () => { m.remove(); map.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    tile.current?.remove(); tile.current = null;
    // kunci ditolak: jangan tampilkan gambar "Invalid key", cukup latar polos + penanda toko
    if (map.current && tl && keadaan !== 'ditolak' && keadaan !== 'cek') tile.current = L.tileLayer(tl.url, { maxZoom: 19, attribution: tl.attr }).addTo(map.current);
  }, [tl?.url, tl?.attr, keadaan]);

  useEffect(() => {
    const g = lapis.current, m = map.current;
    if (!g || !m) return;
    g.clearLayers();
    // toko jadwal hari ini digambar lebih dulu, supaya namanya didahulukan saat nama bertabrakan
    const urut = [...tampil].sort((a, b) => Number(hariIds.has(b.id)) - Number(hariIds.has(a.id)));
    for (const t of urut) {
      const mk = L.marker([t.lat, t.lng], { icon: ikon(t, statusToko(t, now), hariIds.has(t.id), t.id === sel, s.accent, sudah.has(t.id!) ? TANDA[statusKunjungan(sudah.get(t.id!)!)].warna : undefined), keyboard: false, zIndexOffset: t.id === sel ? 1000 : 0 });
      mk.on('click', (e) => { L.DomEvent.stopPropagation(e); setSel(t.id); });
      mk.addTo(g);
    }
    const k = `${filter}|${q}|${tampil.map((t) => t.id).join(',')}`;
    if (k !== kunci.current) {
      kunci.current = k;
      const pts: L.LatLngTuple[] = tampil.map((t) => [t.lat, t.lng]);
      if (pos) pts.push([pos.lat, pos.lng]);
      if (pts.length > 1) m.fitBounds(L.latLngBounds(pts), { padding: [70, 70], maxZoom: 17 });
      else if (pts.length === 1) m.setView(pts[0], 16);
    }
    requestAnimationFrame(() => rapikanNama(el.current));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tampil, sel, hariIds, sudah, filter, q, now, s.accent]);

  // Titik biru "posisi saya" + lingkar ketepatan GPS, diperbarui saat bergerak tanpa menggambar ulang toko
  useEffect(() => {
    const m = map.current;
    if (!m || !pos) return;
    const ll: L.LatLngTuple = [pos.lat, pos.lng];
    if (!diri.current) {
      diri.current = {
        lingkar: L.circle(ll, { radius: pos.akurasi, interactive: false, color: '#2563EB', weight: 1, opacity: 0.4, fillColor: '#2563EB', fillOpacity: 0.1 }).addTo(m),
        titik: L.marker(ll, { interactive: false, keyboard: false, zIndexOffset: 2000, icon: L.divIcon({ className: '', iconSize: [26, 26], iconAnchor: [13, 13], html: '<div style="width:26px;height:26px;border-radius:999px;background:rgba(37,99,235,.2);display:flex;align-items:center;justify-content:center"><span style="width:14px;height:14px;border-radius:999px;background:#2563EB;border:3px solid #fff;box-shadow:0 1px 4px rgba(15,23,42,.4)"></span></div>' }) }).addTo(m),
      };
    } else {
      diri.current.titik.setLatLng(ll);
      diri.current.lingkar.setLatLng(ll).setRadius(pos.akurasi);
    }
    if (mintaPusat) { m.setView(ll, Math.max(m.getZoom(), 17), { animate: true }); setMintaPusat(false); }
  }, [pos, mintaPusat]);

  const keLokasiSaya = () => {
    if (pos && statusLokasi === 'ok' && map.current) { map.current.setView([pos.lat, pos.lng], Math.max(map.current.getZoom(), 17), { animate: true }); return; }
    setMintaPusat(true);
    void cariLokasi();
  };

  useEffect(() => {
    const t = aktif.find((x) => x.id === sel);
    if (t && map.current) {
      // geser sedikit ke bawah supaya penanda tidak tertutup panel info
      const m = map.current;
      const p = m.project([t.lat, t.lng], m.getZoom());
      p.y += Math.min(190, m.getSize().y * 0.22);
      m.panTo(m.unproject(p, m.getZoom()), { animate: true });
    }
  }, [sel, aktif]);

  const toko = aktif.find((t) => t.id === sel);
  useEffect(() => { setSembunyiTambah(!!toko); return () => setSembunyiTambah(false); }, [toko]);
  useKembaliMenutup(!!toko, () => setSel(undefined)); // tombol kembali menutup jendela toko dulu
  const chip = (k: Filter, l: string) => (
    <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}
      className={`h-11 rounded-full border-0 px-3.5 text-[13px] font-bold shadow-[0_2px_8px_rgba(15,23,42,0.15)] ${filter === k ? 'bg-accent text-white' : 'bg-card text-ink'}`}>{l} · {jumlah[k]}</button>
  );

  return (
    <div className="relative h-full overflow-hidden bg-[#E8EEE4]">
      <div ref={el} className="absolute inset-0" />
      <div className="pt-safe pointer-events-none absolute inset-x-4 top-4 z-[500] flex flex-col gap-2.5">
        <label className="pointer-events-auto flex h-12 items-center gap-2.5 rounded-[14px] bg-card px-3.5 shadow-[0_2px_10px_rgba(15,23,42,0.12)]">
          <span className="text-sub"><Icon n="search" s={20} /></span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari toko atau pemilik" placeholder="Cari toko atau pemilik" className="min-w-0 flex-1 border-0 bg-transparent text-[15px] outline-none" />
        </label>
        <div className="pointer-events-auto flex gap-2">{chip('hari', 'Hari ini')}{chip('lewat', 'Lewat tempo')}{chip('semua', 'Semua')}</div>
        <div className="pointer-events-auto flex items-center gap-3 self-start rounded-full bg-card/95 px-3 py-[7px] text-[11.5px] font-semibold text-sub">
          {([['lancar', 'Lancar'], ['perhatian', 'Perhatian'], ['bermasalah', 'Bermasalah'], ['prospek', 'Prospek']] as const).map(([k, l]) => (
            <span key={k} className="inline-flex items-center gap-[5px]"><span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: WARNA[k] }} />{l}</span>
          ))}
        </div>
        {!tl && !toko && (
          <p className="pointer-events-auto self-start rounded-xl bg-warn-soft px-3 py-2 text-[12px] font-semibold text-warn-ink">Gambar peta belum dipasang. Penanda toko tetap bisa dipakai.</p>
        )}
        {!toko && <PesanPeta keadaan={keadaan} />}
        {!toko && <PesanLokasi status={statusLokasi} pos={pos} diminta={mintaPusat} cobaLagi={keLokasiSaya} />}
      </div>
      {!toko && (
        <div className="pb-safe absolute bottom-4 left-4 z-[500] flex flex-col items-start gap-2">
          <button type="button" onClick={keLokasiSaya} aria-label="Lokasi saya"
            className={`flex size-11 items-center justify-center rounded-xl border-0 bg-card shadow-[0_2px_10px_rgba(15,23,42,0.2)] ${statusLokasi === 'ok' ? 'text-[#2563EB]' : 'text-sub'}`}>
            <Icon n="lokasi" s={22} w={2.2} />
          </button>
          {tl && <TombolJenisPeta jenis={jenis} onUbah={setJenis} />}
        </div>
      )}

      {toko && <Sheet toko={toko} hariIni={hariIds.has(toko.id)} sudah={sudah.get(toko.id!)} tutup={() => setSel(undefined)} />}
    </div>
  );
}

function Sheet({ toko: t, hariIni, sudah, tutup }: { toko: Toko; hariIni: boolean; sudah?: HariIniToko; tutup: () => void }) {
  const nav = useNav();
  const foto = useBlobUrl(t.foto);
  const notas = useNotaToko(t.id);
  const bulanIni = tagihanBulanIni(notas ?? []);
  const st = labelStatus(t);
  const [rencana, setRencana] = useState(false);
  const { ref: lembar, pegangan } = useGeserTutup<HTMLElement>(tutup);
  const lk = 'flex h-14 flex-col items-center justify-center gap-0.5 rounded-xl border border-line bg-card text-[12.5px] font-bold text-ink no-underline';
  return (
    <>
    <section ref={lembar} aria-label="Info toko terpilih" className="absolute inset-x-0 bottom-0 z-[600] flex max-h-[85%] flex-col *:shrink-0 gap-3.5 overflow-y-auto rounded-t-3xl bg-card px-4 pb-4 pt-2.5 shadow-[0_-4px_20px_rgba(15,23,42,0.12)]">
      <button type="button" aria-label="Tutup info toko" onClick={tutup} {...pegangan} className="-mx-4 -mt-2.5 h-8 w-[calc(100%+2rem)] cursor-grab self-center border-0 bg-transparent p-0"><span className="mx-auto block h-[5px] w-10 rounded-full bg-edge" /></button>
      <div className="-mt-2 flex items-center gap-3" {...pegangan}>
        <div className="size-[76px] flex-none overflow-hidden rounded-[14px] bg-line text-center text-[11px] font-semibold text-sub">
          {foto ? <img src={foto} alt={`Foto depan ${t.nama}`} className="size-full object-cover" /> : <span className="flex size-full items-center justify-center">Foto depan</span>}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 className="truncate text-[18px] font-extrabold">{t.nama}</h2>
          <p className="truncate text-[13px] text-sub">{[t.pemilik, t.alamat].filter(Boolean).join(' · ') || 'Pemilik belum diisi'}</p>
          <div className="flex flex-wrap gap-1.5"><TandaHariIni h={sudah} jadwal={hariIni} /><Pill bg={st.bg} fg={st.fg} className="!px-2 !py-[3px]">{st.teks}</Pill>{hariIni && !sudah && <Pill bg="color-mix(in srgb, var(--accent) 12%, white)" fg="var(--accent)" className="!px-2 !py-[3px]">Jadwal hari ini</Pill>}</div>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {[['Piutang', rp(t.piutang)], ['Barang di toko', rp(t.stokNilai)], ['Bulan ini', rp(bulanIni)]].map(([l, v]) => (
          <div key={l} className="flex flex-col gap-[3px] rounded-xl bg-field p-2.5"><p className="text-[11.5px] font-semibold text-sub">{l}</p><p className="whitespace-nowrap text-[clamp(12.5px,3.7vw,15px)] font-extrabold tracking-tight">{v}</p></div>
        ))}
      </div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12.5px] text-sub">{jadwalBerikut(t) ? <>Jadwal <b className="text-ink">{hariPendek(jadwalBerikut(t)!)}</b>{t.rencana?.catatan ? ` · ${t.rencana.catatan}` : ''}</> : t.kunjunganTerakhir ? `Kunjungan terakhir ${hariPendek(t.kunjunganTerakhir)}` : 'Belum ada kunjungan'}</p>
        <button type="button" onClick={() => nav.buka({ n: 'detailToko', tokoId: t.id! })} className="h-8 border-0 bg-transparent p-0 text-[13px] font-bold text-accent">Semua nota</button>
      </div>
      <CatatanTerakhir tokoId={t.id!} />
      <div className="grid grid-cols-4 gap-2">
        <a href={t.hp ? `tel:${t.hp}` : undefined} aria-disabled={!t.hp} className={`${lk} ${t.hp ? '' : 'pointer-events-none opacity-40'}`}><Icon n="phone" /> Telepon</a>
        <a href={t.hp ? `https://wa.me/${nomorWa(t.hp)}` : undefined} target="_blank" rel="noopener noreferrer" aria-disabled={!t.hp} className={`${lk} ${t.hp ? '' : 'pointer-events-none opacity-40'}`}><Icon n="chat" /> WhatsApp</a>
        <a href={`https://www.google.com/maps/dir/?api=1&destination=${t.lat},${t.lng}&travelmode=driving`} target="_blank" rel="noopener noreferrer" className={lk}><Icon n="route" /> Rute</a>
        <button type="button" onClick={() => setRencana(true)} className={lk}><Icon n="calendar" /> Jadwal</button>
      </div>
      <TombolAksiToko tokoId={t.id!} />
    </section>
    {rencana && <LembarRencana toko={t} tutup={() => setRencana(false)} />}
    </>
  );
}

/** Pesan bila titik lokasi sales tidak bisa ditampilkan, dengan cara memperbaikinya. */
function PesanLokasi({ status, pos, diminta, cobaLagi }: { status: StatusLokasi; pos: Posisi | null; diminta: boolean; cobaLagi: () => void }) {
  let teks = '';
  if (status === 'ditolak') teks = native() ? 'Izin lokasi untuk Ider belum diberikan. Buka Setelan HP → Aplikasi → Ider → Izin → Lokasi → Izinkan.' : 'Izin lokasi untuk situs ini ditolak. Ketuk ikon di sebelah alamat situs di Chrome → Izin → Lokasi → Izinkan.';
  else if (status === 'mati') teks = 'Lokasi (GPS) HP sedang mati. Nyalakan Lokasi dari panel atas HP.';
  else if (status === 'galat') teks = 'Lokasi belum didapat. Coba di tempat terbuka.';
  else if (status === 'mencari' && (diminta || !pos)) teks = 'Mencari lokasi Anda…';
  else if (pos && pos.akurasi > 500) teks = `Lokasi kurang tepat (±${pos.akurasi >= 1000 ? `${(pos.akurasi / 1000).toFixed(1)} km` : `${Math.round(pos.akurasi)} m`}). Izinkan "Lokasi akurat" untuk Ider dan nyalakan GPS.`;
  if (!teks) return null;
  const tombol = status !== 'mencari' && status !== 'ok';
  return (
    <div role="status" className="pointer-events-auto flex items-center gap-2 self-start rounded-xl bg-card/95 px-3 py-2 text-[12.5px] leading-snug text-ink shadow-[0_2px_8px_rgba(15,23,42,0.12)]">
      <span className={status === 'ditolak' || status === 'mati' ? 'text-bad-ink' : 'text-[#2563EB]'}><Icon n="lokasi" s={16} /></span>
      <span className="min-w-0">{teks}</span>
      {tombol && <button type="button" onClick={cobaLagi} className="h-8 flex-none rounded-lg border-0 bg-accent px-2.5 text-[12px] font-bold text-white">Coba lagi</button>}
    </div>
  );
}
