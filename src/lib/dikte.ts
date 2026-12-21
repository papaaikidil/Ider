import { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { SpeechRecognition as SR } from '@capacitor-community/speech-recognition';

/*
 * Dikte: sales bicara, aplikasi menulis.
 * - Web (Chrome): Web Speech API, bahasa id-ID. Butuh internet karena dikenali di server Google.
 * - APK: plugin pengenal suara Android (layanan Google di HP). Biasanya juga butuh internet.
 * Satu "sesi" berhenti sendiri setelah jeda bicara; selama tombol masih aktif, sesi dimulai lagi.
 * Kalau 8 detik tidak ada suara, dikte berhenti supaya mikrofon tidak menyala terus.
 */

const DIAM_MAKS = 8000;

interface HasilWeb { isFinal: boolean; 0: { transcript: string } }
interface EventWeb { resultIndex: number; results: ArrayLike<HasilWeb> }
interface PengenalWeb {
  lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number;
  onresult: ((e: EventWeb) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}
type KelasWeb = new () => PengenalWeb;

const kelasWeb = (): KelasWeb | undefined => {
  const w = window as unknown as { SpeechRecognition?: KelasWeb; webkitSpeechRecognition?: KelasWeb };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};
const asli = () => Capacitor.isNativePlatform();

/** Gabungkan teks lama dengan hasil dikte: huruf besar di awal kalimat, titik di antara ucapan. */
export function gabungTeks(lama: string, baru: string): string {
  const b = baru.trim();
  if (!b) return lama;
  const kap = b[0].toUpperCase() + b.slice(1);
  const a = lama.trimEnd();
  if (!a) return kap;
  return a + (/[.!?,;:]$/.test(a) ? ' ' : '. ') + kap;
}

const pesanGalat = (kode: string) =>
  /not-allowed|denied|permission/i.test(kode) ? 'Izin mikrofon ditolak. Izinkan di pengaturan HP atau browser.'
    : /network/i.test(kode) ? 'Dikte butuh internet. Coba lagi saat ada sinyal, atau ketik saja.'
      : /audio-capture/i.test(kode) ? 'Mikrofon tidak bisa dipakai. Mungkin sedang dipakai aplikasi lain.'
        : 'Dikte berhenti. Coba lagi.';

export interface Dikte {
  didukung: boolean | undefined; // undefined = sedang dicek
  aktif: boolean;
  sementara: string; // teks yang sedang dikenali, belum final
  galat: string;
  mulai: () => void;
  berhenti: () => void;
}

/** onFinal dipanggil untuk setiap ucapan yang sudah final. */
export function useDikte(onFinal: (teks: string) => void): Dikte {
  const [didukung, setDidukung] = useState<boolean | undefined>(asli() ? undefined : !!kelasWeb());
  const [aktif, setAktif] = useState(false);
  const [sementara, setSementara] = useState('');
  const [galat, setGalat] = useState('');
  const cb = useRef(onFinal);
  cb.current = onFinal;
  const ingin = useRef(false); // pengguna masih ingin mendikte
  const terakhir = useRef(0); // waktu suara terakhir dikenali
  const web = useRef<PengenalWeb | null>(null);
  const sesiTeks = useRef(''); // hasil parsial sesi asli
  const pendengar = useRef<PluginListenerHandle[]>([]);

  useEffect(() => {
    if (!asli()) return;
    SR.available().then((r) => setDidukung(r.available), () => setDidukung(false));
  }, []);

  const selesai = useCallback(() => {
    ingin.current = false;
    setAktif(false);
    setSementara('');
  }, []);

  /* ---------- Web ---------- */
  const mulaiWeb = useCallback(() => {
    const K = kelasWeb();
    if (!K) return;
    const r = new K();
    r.lang = 'id-ID';
    r.interimResults = true;
    r.continuous = false; // di Chrome Android mode continuous sering mengulang kata; sesi pendek lebih rapi
    r.maxAlternatives = 1;
    r.onresult = (e) => {
      let s = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const h = e.results[i];
        if (h.isFinal) cb.current(h[0].transcript);
        else s += h[0].transcript;
      }
      terakhir.current = Date.now();
      setSementara(s);
    };
    r.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      setGalat(pesanGalat(e.error));
      ingin.current = false;
    };
    r.onend = () => {
      setSementara('');
      if (ingin.current && Date.now() - terakhir.current < DIAM_MAKS) {
        try { r.start(); return; } catch { /* jatuh ke selesai */ }
      }
      web.current = null;
      selesai();
    };
    web.current = r;
    r.start();
  }, [selesai]);

  /* ---------- APK ---------- */
  const mulaiSesiAsli = useCallback(async () => {
    sesiTeks.current = '';
    await SR.start({ language: 'id-ID', partialResults: true, popup: false, maxResults: 1 });
  }, []);

  const mulaiAsli = useCallback(async () => {
    let izin = await SR.checkPermissions();
    if (izin.speechRecognition !== 'granted') izin = await SR.requestPermissions();
    if (izin.speechRecognition !== 'granted') throw new Error('permission');
    pendengar.current.forEach((h) => void h.remove());
    pendengar.current = [
      await SR.addListener('partialResults', (d) => {
        const t = d.matches?.[0] ?? '';
        if (t) { sesiTeks.current = t; terakhir.current = Date.now(); setSementara(t); }
      }),
      await SR.addListener('listeningState', (d) => {
        if (d.status !== 'stopped') return;
        if (sesiTeks.current) cb.current(sesiTeks.current);
        sesiTeks.current = '';
        setSementara('');
        if (ingin.current && Date.now() - terakhir.current < DIAM_MAKS) {
          mulaiSesiAsli().catch(() => selesai());
        } else {
          pendengar.current.forEach((h) => void h.remove());
          pendengar.current = [];
          selesai();
        }
      }),
    ];
    await mulaiSesiAsli();
  }, [mulaiSesiAsli, selesai]);

  const mulai = useCallback(() => {
    if (ingin.current) return;
    setGalat('');
    ingin.current = true;
    terakhir.current = Date.now();
    setAktif(true);
    if (asli()) {
      mulaiAsli().catch((e: unknown) => { setGalat(pesanGalat(e instanceof Error ? e.message : String(e))); selesai(); });
    } else {
      try { mulaiWeb(); } catch (e) { setGalat(pesanGalat(e instanceof Error ? e.message : '')); selesai(); }
    }
  }, [mulaiAsli, mulaiWeb, selesai]);

  const berhenti = useCallback(() => {
    ingin.current = false;
    if (asli()) void SR.stop().catch(() => selesai());
    else if (web.current) web.current.stop();
    else selesai();
  }, [selesai]);

  // Matikan mikrofon saat layar ditutup.
  useEffect(() => () => {
    ingin.current = false;
    if (asli()) { void SR.stop().catch(() => undefined); pendengar.current.forEach((h) => void h.remove()); }
    else web.current?.abort();
  }, []);

  return { didukung, aktif, sementara, galat, mulai, berhenti };
}
