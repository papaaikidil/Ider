import { useGeserTutup, useKembaliMenutup } from '../lib/kembali';
import { useEffect, useMemo, type ReactNode } from 'react';
import { useNav } from '../lib/nav';

const P: Record<string, ReactNode> = {
  check: <path d="m5 12 4.5 4.5L19 7" />,
  cloud: (<><path d="M7 18a5 5 0 1 1 1-9.9A6 6 0 0 1 19 10a4 4 0 0 1-1 8z" /><path d="m9.5 13 2 2 3.5-3.5" /></>),
  map: (<><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z" /><path d="M9 4v14M15 6v14" /></>),
  calendar: (<><rect x="3" y="4" width="18" height="17" rx="3" /><path d="M8 2v4M16 2v4M3 10h18" /></>),
  store: (<><path d="M4 10v10h16V10" /><path d="M3 4h18l-1.5 6H4.5L3 4z" /><path d="M10 20v-5h4v5" /></>),
  user: (<><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></>),
  atur: (<><circle cx="12" cy="12" r="3.2" /><path d="M12 2.5v3M12 18.500v3M2.5 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M5.300 18.700l2.100-2.100M16.600 7.400l2.100-2.100" /><circle cx="12" cy="12" r="6.6" /></>),
  alert: (<><circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16.5v.5" /></>),
  info: (<><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 7.5v.5" /></>),
  next: <path d="m9 6 6 6-6 6" />,
  back: <path d="M19 12H5M11 6l-6 6 6 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  search: (<><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>),
  camera: (<><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>),
  phone: <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" />,
  chat: <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />,
  route: <path d="M3 11 21 3l-8 18-2-8-8-2z" />,
  mic: (<><rect x="9" y="3" width="6" height="12" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>),
  stop: <rect x="6" y="6" width="12" height="12" rx="2" />,
  pause: <path d="M9 5v14M15 5v14" />,
  play: <path d="M8 5v14l11-7z" />,
  sparkle: <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  lokasi: (<><circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="2.5" fill="currentColor" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></>),
  note: (<><path d="M6 3h9l4 4v14H6z" /><path d="M9 11h7M9 15h7M9 19h4" /></>),
};

export function Icon({ n, s = 18, w = 2, className }: { n: keyof typeof P; s?: number; w?: number; className?: string }) {
  return (
    <svg aria-hidden="true" width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" className={className}>
      {P[n]}
    </svg>
  );
}

export function Pill({ bg, fg, children, className = '' }: { bg: string; fg: string; children: ReactNode; className?: string }) {
  return <span className={`inline-block whitespace-nowrap rounded-full px-2 py-[2px] text-[11.5px] font-bold ${className}`} style={{ background: bg, color: fg }}>{children}</span>;
}

export function Dot({ warna }: { warna: string }) {
  return <span aria-hidden="true" className="size-3 flex-none rounded-full" style={{ background: warna }} />;
}

export function HeaderBack({ judul, sub, aksi }: { judul: string; sub?: string; aksi?: ReactNode }) {
  const { kembali } = useNav();
  return (
    <header className="pt-safe flex items-center gap-3 px-4 pb-3 pt-4">
      <button type="button" aria-label="Kembali" onClick={kembali} className="flex size-11 flex-none items-center justify-center rounded-xl border border-line bg-card text-ink">
        <Icon n="back" s={20} w={2.2} />
      </button>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <h1 className="truncate text-[18px] font-extrabold">{judul}</h1>
        {sub && <p className="truncate text-[13px] text-sub">{sub}</p>}
      </div>
      {aksi}
    </header>
  );
}

export function Langkah({ aktif }: { aktif: 1 | 2 }) {
  const t = ['1 · Hitung barang', '2 · Bayar & titip ulang'];
  return (
    <div className="grid grid-cols-2 gap-1.5 px-4 pb-3">
      {t.map((x, i) => (
        <div key={x} className="flex flex-col gap-1.5">
          <span aria-hidden="true" className={`h-1.5 rounded-full ${i < aktif ? 'bg-accent' : 'bg-line'}`} />
          <p className={`text-[12px] ${i + 1 === aktif ? 'font-bold text-accent' : 'font-semibold text-mute'}`}>{x}</p>
        </div>
      ))}
    </div>
  );
}

export function Footer({ children }: { children: ReactNode }) {
  return <footer className="pb-safe border-t border-line bg-card px-4 pb-[18px] pt-3.5">{children}</footer>;
}

export function TombolUtama({ children, onClick, disabled, tinggi = 52, className = '' }: { children: ReactNode; onClick?: () => void; disabled?: boolean; tinggi?: number; className?: string }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} style={{ height: tinggi }} className={`flex w-full items-center justify-center gap-2 rounded-[14px] border-0 bg-accent text-[15px] font-bold text-white disabled:opacity-40 ${className}`}>
      {children}
    </button>
  );
}

export function TombolKedua({ children, onClick, className = '', disabled }: { children: ReactNode; onClick?: () => void; className?: string; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={`flex h-12 items-center justify-center gap-1.5 rounded-xl border border-edge bg-card text-[14px] font-bold text-ink disabled:opacity-40 ${className}`}>
      {children}
    </button>
  );
}

export function Stepper({ nilai, onUbah, label, warna, maks = 999 }: { nilai: number; onUbah: (n: number) => void; label: string; warna?: 'rusak'; maks?: number }) {
  const r = warna === 'rusak';
  const btn = `flex size-11 items-center justify-center border-0 ${r ? 'bg-warn-soft text-warn-ink' : 'bg-field text-ink'}`;
  const klem = (n: number) => Math.max(0, Math.min(maks, Number.isFinite(n) ? n : 0));
  return (
    <div className={`flex flex-none items-center overflow-hidden rounded-xl border ${r ? 'border-warn-line' : 'border-line'}`}>
      <button type="button" aria-label={`Kurangi ${label}`} onClick={() => onUbah(klem(nilai - 1))} className={btn}><Icon n="minus" w={2.4} /></button>
      <input aria-label={label} inputMode="numeric" value={String(nilai)} onFocus={(e) => e.target.select()}
        onChange={(e) => onUbah(klem(parseInt(e.target.value.replace(/\D/g, ''), 10)))}
        className={`h-11 w-14 border-0 bg-card p-0 text-center text-[18px] font-extrabold ${r ? 'text-warn-ink' : 'text-ink'}`} />
      <button type="button" aria-label={`Tambah ${label}`} onClick={() => onUbah(klem(nilai + 1))} className={btn}><Icon n="plus" w={2.4} /></button>
    </div>
  );
}

export function Kartu({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-line bg-card p-4 ${className}`}>{children}</section>;
}

export function Field({ label, children, wajib }: { label: string; children: ReactNode; wajib?: boolean }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="text-[13px] font-bold">{label}{wajib && <span className="text-bad-ink"> *</span>}</span>
      {children}
    </label>
  );
}
export const inputCls = 'box-border h-12 w-full rounded-xl border border-edge bg-card px-3.5 text-[15px] text-ink';

export function BottomNav() {
  const nav = useNav();
  const aktif = nav.layar.n;
  const tabs = [
    { t: 'home', label: 'Hari ini', ic: 'calendar' },
    { t: 'peta', label: 'Peta', ic: 'map' },
    { t: 'toko', label: 'Toko', ic: 'store' },
    { t: 'akun', label: 'Profil', ic: 'user' },
    { t: 'atur', label: 'Pengaturan', ic: 'atur' },
  ] as const;
  return (
    <nav aria-label="Menu utama" className="pb-safe grid flex-none grid-cols-5 border-t border-line bg-card">
      {tabs.map((x) => (
        <button key={x.t} type="button" aria-current={aktif === x.t ? 'page' : undefined} onClick={() => nav.tab(x.t)}
          className={`flex h-[72px] flex-col items-center justify-center gap-1 border-0 bg-transparent text-[11.5px] ${aktif === x.t ? 'font-bold text-accent' : 'font-semibold text-mute'}`}>
          <Icon n={x.ic} s={22} />
          <span>{x.label}</span>
        </button>
      ))}
    </nav>
  );
}

/** URL objek untuk Blob (foto toko), dibersihkan otomatis. */
export function useBlobUrl(b?: Blob): string | undefined {
  const url = useMemo(() => (b ? URL.createObjectURL(b) : undefined), [b]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  return url;
}

export function Kosong({ judul, isi, children }: { judul: string; isi: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      <p className="text-[16px] font-extrabold">{judul}</p>
      <p className="text-[13.5px] leading-relaxed text-sub">{isi}</p>
      {children && <div className="mt-2 flex w-full max-w-xs flex-col gap-2">{children}</div>}
    </div>
  );
}

/* Lapisan di atas layar (menu, lembar bawah). Berada di dalam bingkai aplikasi, di atas peta. */
export function Lapisan({ tutup, children, bawah = true, z = 'z-[1200]' }: { tutup: () => void; children: ReactNode; bawah?: boolean; z?: string }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') tutup(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [tutup]);
  useKembaliMenutup(true, tutup); // tombol kembali menutup jendela ini dulu
  const { ref, pegangan } = useGeserTutup<HTMLDivElement>(tutup);
  return (
    <div className={`absolute inset-0 ${z} flex flex-col ${bawah ? 'justify-end' : ''}`}>
      <button type="button" aria-label="Tutup" onClick={tutup} className="absolute inset-0 border-0 bg-[rgba(15,23,42,0.45)] p-0" />
      {bawah ? (
        // lembar bawah: bisa digeser ke bawah lewat garis pegangan di atasnya
        <div ref={ref} className="pointer-events-none absolute inset-0 flex flex-col justify-end *:pointer-events-auto">
          <div aria-hidden="true" {...pegangan} className="relative z-10 -mb-7 flex h-7 shrink-0 cursor-grab items-start justify-center pt-2"><span className="block h-[5px] w-10 rounded-full bg-edge" /></div>
          {children}
        </div>
      ) : children}
    </div>
  );
}

