import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Toko } from '../lib/db';
import { nomorWa, rp, hariPendek } from '../lib/format';
import { labelStatus, statusToko, telatHari, WARNA, type Status } from '../lib/status';
import { useSettings } from '../lib/settings';
import { tileAktif } from '../lib/peta';
import { useNav } from '../lib/nav';
import { usePosisi } from '../lib/posisi';
import { Icon, Pill, TombolUtama, useBlobUrl } from '../components/ui';
import { tokoJadwalHariIni } from './Home';
import { CatatanTerakhir } from '../components/Catatan';

const SVG: Record<Status, string> = {
  lancar: '<path d="m6 12 4 4 8-8"/>',
  perhatian: '<path d="M12 6v8M12 18.5v.5"/>',
  bermasalah: '<path d="M12 6v8M12 18.5v.5"/>',
  prospek: '<path d="M12 6v12M6 12h12"/>',
};

function ikon(t: Toko, st: Status, hariIni: boolean, pilih: boolean, aksen: string) {
  const u = pilih ? 40 : 30;
  const stroke = st === 'perhatian' ? '#422006' : '#FFFFFF';
  const ring = hariIni ? `0 0 0 3px ${aksen},` : '';
  const label = pilih ? `<div style="position:absolute;bottom:48px;left:50%;transform:translateX(-50%);white-space:nowrap;padding:6px 12px;border-radius:999px;background:#0F172A;color:#fff;font:700 12.5px 'Plus Jakarta Sans Variable',sans-serif;box-shadow:0 2px 8px rgba(15,23,42,.25)">${t.nama.replace(/</g, '&lt;')}</div>` : '';
  return L.divIcon({
    className: '', iconSize: [44, 44], iconAnchor: [22, 22],
    html: `<div style="position:relative;width:44px;height:44px;display:flex;align-items:center;justify-content:center">${label}<span style="width:${u}px;height:${u}px;border-radius:999px;background:${WARNA[st]};border:3px solid #fff;box-sizing:border-box;box-shadow:${ring}0 2px 6px rgba(15,23,42,.3);display:flex;align-items:center;justify-content:center"><svg width="${u / 2}" height="${u / 2}" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">${SVG[st]}</svg></span></div>`,
  });
}

type Filter = 'hari' | 'lewat' | 'semua';

export default function Peta({ pilih }: { pilih?: number }) {
  const nav = useNav();
  const s = useSettings();
  const tl = tileAktif(s);
  const { pos } = usePosisi();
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
  const hariIds = useMemo(() => new Set(tokoJadwalHariIni(aktif, now).map((t) => t.id)), [aktif, now]);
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
    return () => { m.remove(); map.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    tile.current?.remove(); tile.current = null;
    if (map.current && tl) tile.current = L.tileLayer(tl.url, { maxZoom: 19, attribution: tl.attr }).addTo(map.current);
  }, [tl?.url, tl?.attr]);

  useEffect(() => {
    const g = lapis.current, m = map.current;
    if (!g || !m) return;
    g.clearLayers();
    for (const t of tampil) {
      const mk = L.marker([t.lat, t.lng], { icon: ikon(t, statusToko(t, now), hariIds.has(t.id), t.id === sel, s.accent), keyboard: false, zIndexOffset: t.id === sel ? 1000 : 0 });
      mk.on('click', (e) => { L.DomEvent.stopPropagation(e); setSel(t.id); });
      mk.addTo(g);
    }
    if (pos) L.marker([pos.lat, pos.lng], { interactive: false, icon: L.divIcon({ className: '', iconSize: [24, 24], iconAnchor: [12, 12], html: '<div style="width:24px;height:24px;border-radius:999px;background:rgba(37,99,235,.18);display:flex;align-items:center;justify-content:center"><span style="width:12px;height:12px;border-radius:999px;background:#2563EB;border:2px solid #fff"></span></div>' }) }).addTo(g);
    const k = `${filter}|${q}|${tampil.map((t) => t.id).join(',')}`;
    if (k !== kunci.current) {
      kunci.current = k;
      const pts: L.LatLngTuple[] = tampil.map((t) => [t.lat, t.lng]);
      if (pos) pts.push([pos.lat, pos.lng]);
      if (pts.length > 1) m.fitBounds(L.latLngBounds(pts), { padding: [60, 60], maxZoom: 16 });
      else if (pts.length === 1) m.setView(pts[0], 16);
    }
  }, [tampil, sel, pos, hariIds, filter, q, now, s.accent]);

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
          <button type="button" onClick={() => nav.tab('akun')} className="pointer-events-auto self-start rounded-xl bg-warn-soft px-3 py-2 text-left text-[12px] font-semibold text-warn-ink">Peta dasar belum diatur. Ketuk untuk mengisi di Akun.</button>
        )}
      </div>

      {!toko && (
        <button type="button" onClick={() => nav.buka({ n: 'tokoBaru' })} className="absolute bottom-5 right-4 z-[500] flex h-12 items-center gap-2 rounded-full border-0 bg-ink px-4 text-[14px] font-bold text-on-ink shadow-[0_4px_12px_rgba(15,23,42,0.3)]">
          <Icon n="camera" s={20} /> Toko baru
        </button>
      )}
      {toko && <Sheet toko={toko} hariIni={hariIds.has(toko.id)} tutup={() => setSel(undefined)} />}
    </div>
  );
}

function Sheet({ toko: t, hariIni, tutup }: { toko: Toko; hariIni: boolean; tutup: () => void }) {
  const nav = useNav();
  const foto = useBlobUrl(t.foto);
  const riwayat = useLiveQuery(() => db.kunjungan.where('tokoId').equals(t.id!).reverse().sortBy('waktu'), [t.id]);
  const bulan = new Date(); bulan.setDate(1); bulan.setHours(0, 0, 0, 0);
  const bulanIni = (riwayat ?? []).filter((k) => k.waktu >= bulan.getTime()).reduce((a, k) => a + k.tagihan, 0);
  const terakhir = riwayat?.[0];
  const st = labelStatus(t);
  const punyaStok = t.stokQty > 0 || (riwayat?.length ?? 0) > 0;
  const lk = 'flex h-12 items-center justify-center gap-1.5 rounded-xl border border-line bg-card text-[13.5px] font-bold text-ink no-underline';
  return (
    <section aria-label="Info toko terpilih" className="absolute inset-x-0 bottom-0 z-[600] flex max-h-[85%] flex-col *:shrink-0 gap-3.5 overflow-y-auto rounded-t-3xl bg-card px-4 pb-4 pt-2.5 shadow-[0_-4px_20px_rgba(15,23,42,0.12)]">
      <button type="button" aria-label="Tutup info toko" onClick={tutup} className="h-4 w-full self-center border-0 bg-transparent p-0"><span className="mx-auto block h-[5px] w-10 rounded-full bg-edge" /></button>
      <div className="flex items-center gap-3">
        <div className="size-[76px] flex-none overflow-hidden rounded-[14px] bg-line text-center text-[11px] font-semibold text-sub">
          {foto ? <img src={foto} alt={`Foto depan ${t.nama}`} className="size-full object-cover" /> : <span className="flex size-full items-center justify-center">Foto depan</span>}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 className="truncate text-[18px] font-extrabold">{t.nama}</h2>
          <p className="truncate text-[13px] text-sub">{[t.pemilik, t.alamat].filter(Boolean).join(' · ') || 'Pemilik belum diisi'}</p>
          <div className="flex gap-1.5"><Pill bg={st.bg} fg={st.fg} className="!px-2 !py-[3px]">{st.teks}</Pill>{hariIni && <Pill bg="color-mix(in srgb, var(--accent) 12%, white)" fg="var(--accent)" className="!px-2 !py-[3px]">Jadwal hari ini</Pill>}</div>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {[['Piutang', rp(t.piutang)], ['Barang di toko', rp(t.stokNilai)], ['Bulan ini', rp(bulanIni)]].map(([l, v]) => (
          <div key={l} className="flex flex-col gap-[3px] rounded-xl bg-field p-2.5"><p className="text-[11.5px] font-semibold text-sub">{l}</p><p className="text-[15px] font-extrabold">{v}</p></div>
        ))}
      </div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12.5px] text-sub">{terakhir ? `Terakhir ${hariPendek(terakhir.waktu)} · dibayar ${rp(terakhir.dibayar)}` : 'Belum ada kunjungan'}</p>
        <button type="button" onClick={() => nav.buka({ n: 'detailToko', tokoId: t.id! })} className="h-8 border-0 bg-transparent p-0 text-[13px] font-bold text-accent">Riwayat</button>
      </div>
      <CatatanTerakhir tokoId={t.id!} />
      <div className="grid grid-cols-3 gap-2">
        <a href={t.hp ? `tel:${t.hp}` : undefined} aria-disabled={!t.hp} className={`${lk} ${t.hp ? '' : 'pointer-events-none opacity-40'}`}><Icon n="phone" /> Telepon</a>
        <a href={t.hp ? `https://wa.me/${nomorWa(t.hp)}` : undefined} target="_blank" rel="noopener noreferrer" aria-disabled={!t.hp} className={`${lk} ${t.hp ? '' : 'pointer-events-none opacity-40'}`}><Icon n="chat" /> WhatsApp</a>
        <a href={`https://www.google.com/maps/dir/?api=1&destination=${t.lat},${t.lng}&travelmode=driving`} target="_blank" rel="noopener noreferrer" className={lk}><Icon n="route" /> Rute</a>
      </div>
      <TombolUtama tinggi={50} onClick={() => nav.buka({ n: 'kunjungan', tokoId: t.id! })}><span>{punyaStok ? 'Mulai kunjungan' : 'Titip barang pertama'}</span><Icon n="next" w={2.2} /></TombolUtama>
    </section>
  );
}
