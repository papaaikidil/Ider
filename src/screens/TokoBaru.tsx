import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { tambahToko } from '../lib/db';
import { jam, hariPendek } from '../lib/format';
import { useNav } from '../lib/nav';
import { ambilFoto, ambilPosisi, type Posisi } from '../lib/perangkat';
import { tileAktif, useJenisPeta, useKeadaanPeta } from '../lib/peta';
import { PesanPeta, TombolJenisPeta } from '../components/PilihPeta';
import { segarkanTokenDrive } from '../lib/drive';
import { Field, Footer, HeaderBack, Icon, inputCls, TombolUtama, useBlobUrl } from '../components/ui';

function MiniPeta({ pos, onGeser }: { pos: Posisi; onGeser: (p: Posisi) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const [jenis, setJenis] = useJenisPeta();
  const keadaan = useKeadaanPeta(jenis);
  const tl = keadaan === 'ditolak' || keadaan === 'cek' ? null : tileAktif(jenis);
  const cb = useRef(onGeser);
  cb.current = onGeser;
  const acuan = useRef(pos);
  useEffect(() => {
    const m = L.map(el.current!, { zoomControl: false, attributionControl: false }).setView([pos.lat, pos.lng], 18);
    if (tl) L.tileLayer(tl.url, { maxZoom: 19 }).addTo(m);
    const mk = L.marker([pos.lat, pos.lng], {
      draggable: true,
      icon: L.divIcon({ className: '', iconSize: [32, 32], iconAnchor: [16, 32], html: '<div style="width:32px;height:32px;border-radius:999px 999px 999px 4px;background:#94A3B8;border:3px solid #fff;box-shadow:0 2px 6px rgba(15,23,42,.3);rotate:-45deg;box-sizing:border-box"></div>' }),
    }).addTo(m);
    mk.on('dragend', () => { const p = mk.getLatLng(); cb.current({ lat: p.lat, lng: p.lng, akurasi: acuan.current.akurasi }); });
    return () => { m.remove(); };
  }, [pos.lat, pos.lng, tl?.url]);
  return (
    <div className="flex flex-col gap-2">
      <div className="relative h-40 overflow-hidden rounded-xl bg-[#E8EEE4]">
        <div ref={el} className="absolute inset-0" />
        {tileAktif() && <div className="absolute bottom-2 left-2 z-[500]"><TombolJenisPeta jenis={jenis} onUbah={setJenis} kecil /></div>}
      </div>
      <PesanPeta keadaan={keadaan} />
    </div>
  );
}

export default function TokoBaru() {
  const nav = useNav();
  const [foto, setFoto] = useState<Blob>();
  const [pos, setPos] = useState<Posisi>();
  const [waktu, setWaktu] = useState(0);
  const [nama, setNama] = useState('');
  const [pemilik, setPemilik] = useState('');
  const [hp, setHp] = useState('');
  const [alamat, setAlamat] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState('');
  const url = useBlobUrl(foto);

  const potret = async () => {
    setGalat(''); setSibuk(true);
    try {
      const f = await ambilFoto();
      if (!f) return;
      setFoto(f); setWaktu(Date.now());
      try { setPos(await ambilPosisi(15000)); } catch { setPos(undefined); setGalat('Lokasi belum didapat. Nyalakan GPS lalu foto ulang.'); }
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Kamera tidak bisa dibuka');
    } finally { setSibuk(false); }
  };

  const akurasiBuruk = pos && pos.akurasi > 30;
  const bisaSimpan = !!foto && !!pos && nama.trim().length > 0;

  return (
    <div className="flex h-full flex-col">
      <HeaderBack judul="Foto toko baru" sub="Lokasi diambil otomatis saat memotret" />
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto *:shrink-0 px-4 pb-4">
        <div className="relative aspect-video w-full flex-none overflow-hidden rounded-2xl bg-edge">
          {url ? <img src={url} alt="Foto depan toko" className="size-full object-cover" /> : (
            <button type="button" onClick={() => void potret()} disabled={sibuk} className="flex size-full flex-col items-center justify-center gap-2 border-0 bg-transparent text-[13px] font-semibold text-sub">
              <Icon n="camera" s={28} /> {sibuk ? 'Membuka kamera…' : 'Foto depan toko'}
            </button>
          )}
          {url && pos && <p className="absolute bottom-2.5 left-2.5 rounded-lg bg-ink/75 px-2 py-[5px] text-[11px] font-semibold text-white">{hariPendek(waktu)} · {jam(waktu)} · {pos.lat.toFixed(5)}, {pos.lng.toFixed(5)}</p>}
          {url && <button type="button" onClick={() => void potret()} disabled={sibuk} className="absolute right-2 top-2 flex h-11 items-center gap-1.5 rounded-xl border-0 bg-card/95 px-3 text-[13px] font-bold text-ink"><Icon n="camera" /> Foto ulang</button>}
        </div>

        {pos && (
          <section className="flex flex-col gap-2.5 rounded-2xl border border-line bg-card p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className={`flex size-6 items-center justify-center rounded-full ${akurasiBuruk ? 'bg-warn-soft text-warn-ink' : 'bg-ok-soft text-ok-ink'}`}><Icon n="check" s={14} w={3} /></span>
                <p className="text-[14px] font-bold">{akurasiBuruk ? 'Lokasi kurang tepat' : 'Lokasi terkunci'}</p>
              </div>
              <span className={`rounded-full px-2 py-[3px] text-[11.5px] font-bold ${akurasiBuruk ? 'bg-warn-soft text-warn-ink' : 'bg-ok-soft text-ok-ink'}`}>Akurasi ±{Math.round(pos.akurasi)} m</span>
            </div>
            <MiniPeta pos={pos} onGeser={setPos} />
            <p className="text-[12px] text-sub">{akurasiBuruk ? 'Akurasi di atas 30 m. Pindah ke tempat terbuka lalu foto ulang, atau geser penanda.' : 'Geser penanda kalau posisinya meleset.'} Koordinat diambil dari GPS HP, bukan dari file foto.</p>
          </section>
        )}
        {galat && <p className="rounded-xl bg-bad-soft p-3 text-[13px] font-semibold text-bad-ink">{galat}</p>}

        <Field label="Nama toko" wajib><input value={nama} onChange={(e) => setNama(e.target.value)} placeholder="mis. Toko Berkah Jaya" className={inputCls} /></Field>
        <div className="grid grid-cols-2 gap-2.5">
          <Field label="Nama pemilik"><input value={pemilik} onChange={(e) => setPemilik(e.target.value)} placeholder="mis. Bu Siti" className={inputCls} /></Field>
          <Field label="No. HP / WA"><input type="tel" value={hp} onChange={(e) => setHp(e.target.value)} placeholder="08…" className={inputCls} /></Field>
        </div>
        <Field label="Alamat (opsional)"><input value={alamat} onChange={(e) => setAlamat(e.target.value)} placeholder="mis. Jl. Mawar No. 12" className={inputCls} /></Field>
        <p className="text-[12px] text-sub">Toko tersimpan sebagai <span className="font-bold">Prospek</span> (penanda abu-abu) sampai ada titipan pertama.</p>
      </div>
      <Footer>
        <TombolUtama disabled={!bisaSimpan} onClick={async () => {
          if (!foto || !pos) return;
          segarkanTokenDrive();
          const id = await tambahToko({ nama: nama.trim(), pemilik: pemilik.trim(), hp: hp.trim(), alamat: alamat.trim(), lat: pos.lat, lng: pos.lng, akurasi: pos.akurasi, foto });
          nav.ganti({ n: 'detailToko', tokoId: id });
        }}><Icon n="plus" w={2.2} /><span>Simpan toko ke peta</span></TombolUtama>
      </Footer>
    </div>
  );
}
