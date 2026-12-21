package id.ider.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.MediaRecorder;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.SystemClock;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import java.io.File;

/**
 * Layanan latar depan untuk merekam suara. Selama layanan ini jalan (ada notifikasi "Ider sedang merekam"),
 * Android mengizinkan mikrofon tetap aktif walau layar mati atau aplikasi ditinggal.
 * Perekamnya disimpan statis supaya plugin bisa menghentikan dan membaca hasilnya langsung.
 */
public class RekamService extends Service {
    static final String KANAL = "ider_rekam";
    static final int ID_NOTIF = 7101;

    private static MediaRecorder perekam;
    private static String jalur;
    private static long mulaiMs;      // waktu mulai (elapsedRealtime)
    private static long jedaSejak;    // 0 bila tidak dijeda
    private static long totalJeda;
    private static PowerManager.WakeLock kunci;

    static synchronized boolean merekam() { return perekam != null; }
    static synchronized boolean dijeda() { return perekam != null && jedaSejak > 0; }
    static synchronized String jalur() { return jalur; }

    static synchronized long durasiMs() {
        if (perekam == null) return 0;
        long kini = SystemClock.elapsedRealtime();
        long jeda = totalJeda + (jedaSejak > 0 ? kini - jedaSejak : 0);
        return kini - mulaiMs - jeda;
    }

    /** Mulai merekam ke berkas .m4a (AAC). Layanan dinyalakan lebih dulu supaya mikrofon boleh jalan di latar. */
    static synchronized void mulai(Context ctx, File berkas) throws Exception {
        if (perekam != null) throw new IllegalStateException("Sedang merekam");
        Intent i = new Intent(ctx, RekamService.class);
        if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i); else ctx.startService(i);

        MediaRecorder r = Build.VERSION.SDK_INT >= 31 ? new MediaRecorder(ctx) : new MediaRecorder();
        try {
            r.setAudioSource(MediaRecorder.AudioSource.MIC);
            r.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
            r.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);
            r.setAudioChannels(1);
            r.setAudioSamplingRate(44100);
            r.setAudioEncodingBitRate(64000);
            r.setOutputFile(berkas.getAbsolutePath());
            r.prepare();
            r.start();
        } catch (Exception e) {
            r.release();
            ctx.stopService(new Intent(ctx, RekamService.class));
            throw e;
        }
        perekam = r;
        jalur = berkas.getAbsolutePath();
        mulaiMs = SystemClock.elapsedRealtime();
        jedaSejak = 0;
        totalJeda = 0;
    }

    static synchronized void jeda() {
        if (perekam == null || jedaSejak > 0) return;
        perekam.pause();
        jedaSejak = SystemClock.elapsedRealtime();
    }

    static synchronized void lanjut() {
        if (perekam == null || jedaSejak == 0) return;
        perekam.resume();
        totalJeda += SystemClock.elapsedRealtime() - jedaSejak;
        jedaSejak = 0;
    }

    /** Hentikan rekaman. Mengembalikan {jalur, durasiMs}; jalur null bila rekaman gagal disimpan. */
    static synchronized Object[] berhenti(Context ctx) {
        if (perekam == null) return new Object[] { null, 0L };
        long durasi = durasiMs();
        String j = jalur;
        try {
            perekam.stop();
        } catch (RuntimeException e) {
            // stop() gagal bila rekaman terlalu pendek; berkasnya tidak bisa dipakai
            new File(j).delete();
            j = null;
        }
        perekam.release();
        perekam = null;
        jalur = null;
        ctx.stopService(new Intent(ctx, RekamService.class));
        return new Object[] { j, durasi };
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(KANAL) == null) {
            NotificationChannel k = new NotificationChannel(KANAL, "Perekaman", NotificationManager.IMPORTANCE_LOW);
            k.setDescription("Tampil selama Ider merekam suara");
            nm.createNotificationChannel(k);
        }
        Intent buka = new Intent(this, MainActivity.class);
        buka.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(this, 0, buka, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification n = new NotificationCompat.Builder(this, KANAL)
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setContentTitle("Ider sedang merekam")
            .setContentText("Ketuk untuk membuka Ider dan menyelesaikan rekaman")
            .setOngoing(true)
            .setContentIntent(pi)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .build();
        int jenis = Build.VERSION.SDK_INT >= 30 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE : 0;
        ServiceCompat.startForeground(this, ID_NOTIF, n, jenis);

        if (kunci == null) {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            kunci = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ider:rekam");
            kunci.setReferenceCounted(false);
            kunci.acquire(4 * 60 * 60 * 1000L); // paling lama 4 jam
        }
        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        if (kunci != null && kunci.isHeld()) kunci.release();
        kunci = null;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
