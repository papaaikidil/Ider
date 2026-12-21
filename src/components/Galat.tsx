import { Component, type ReactNode } from 'react';

/** Penangkap galat: tampilan tidak boleh jadi layar putih. Data di HP tidak terhapus. */
export class Galat extends Component<{ children: ReactNode }, { galat?: Error }> {
  state: { galat?: Error } = {};
  static getDerivedStateFromError(galat: Error) { return { galat }; }
  render() {
    if (!this.state.galat) return this.props.children;
    return (
      <div className="mx-auto flex h-dvh max-w-[480px] flex-col items-center justify-center gap-3 bg-surface px-8 text-center text-ink">
        <p className="text-[18px] font-extrabold">Ada yang tidak beres</p>
        <p className="text-[13.5px] leading-relaxed text-sub">Datamu di HP ini aman. Muat ulang aplikasi. Kalau terulang, kirim pesan di bawah ini ke pembuat aplikasi.</p>
        <p className="w-full break-words rounded-xl bg-bad-soft p-3 text-left text-[12px] text-bad-ink">{this.state.galat.message}</p>
        <button type="button" onClick={() => location.reload()} className="h-12 w-full rounded-[14px] border-0 bg-accent text-[15px] font-bold text-white">Muat ulang</button>
      </div>
    );
  }
}
