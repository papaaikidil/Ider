package id.ider.app;

import android.Manifest;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;

/** Jembatan JavaScript ↔ perekam latar Android, plus kirim berkas suara ke aplikasi Gemini. */
@CapacitorPlugin(
    name = "RekamLatar",
    permissions = {
        @Permission(alias = "mikrofon", strings = { Manifest.permission.RECORD_AUDIO }),
        @Permission(alias = "notifikasi", strings = { "android.permission.POST_NOTIFICATIONS" })
    }
)
public class RekamLatarPlugin extends Plugin {
    static final String PAKET_GEMINI = "com.google.android.apps.bard";

    @PluginMethod
    public void mulai(PluginCall call) {
        if (getPermissionState("mikrofon") != PermissionState.GRANTED) {
            requestPermissionForAlias("mikrofon", call, "setelahIzinMikrofon");
            return;
        }
        setelahMikrofon(call);
    }

    @PermissionCallback
    private void setelahIzinMikrofon(PluginCall call) {
        if (getPermissionState("mikrofon") != PermissionState.GRANTED) {
            call.reject("Izin mikrofon ditolak. Aktifkan lewat pengaturan HP.");
            return;
        }
        setelahMikrofon(call);
    }

    private void setelahMikrofon(PluginCall call) {
        // Android 13+: izin notifikasi supaya tanda "sedang merekam" terlihat. Ditolak pun rekaman tetap jalan.
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifikasi") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifikasi", call, "setelahIzinNotifikasi");
            return;
        }
        jalankan(call);
    }

    @PermissionCallback
    private void setelahIzinNotifikasi(PluginCall call) { jalankan(call); }

    private void jalankan(PluginCall call) {
        try {
            File folder = new File(getContext().getFilesDir(), "rekaman");
            if (!folder.exists() && !folder.mkdirs()) throw new Exception("Folder rekaman tidak bisa dibuat");
            File berkas = new File(folder, "ider-" + System.currentTimeMillis() + ".m4a");
            RekamService.mulai(getContext(), berkas);
            call.resolve();
        } catch (Exception e) {
            call.reject("Tidak bisa mulai merekam: " + e.getMessage());
        }
    }

    @PluginMethod
    public void jeda(PluginCall call) {
        try { RekamService.jeda(); call.resolve(); } catch (Exception e) { call.reject(e.getMessage()); }
    }

    @PluginMethod
    public void lanjut(PluginCall call) {
        try { RekamService.lanjut(); call.resolve(); } catch (Exception e) { call.reject(e.getMessage()); }
    }

    @PluginMethod
    public void berhenti(PluginCall call) {
        Object[] h = RekamService.berhenti(getContext());
        JSObject r = new JSObject();
        if (h[0] == null) { call.reject("Rekaman terlalu pendek atau gagal disimpan"); return; }
        r.put("jalur", Uri.fromFile(new File((String) h[0])).toString());
        r.put("durasiMs", ((Long) h[1]).longValue());
        r.put("mime", "audio/mp4");
        call.resolve(r);
    }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject r = new JSObject();
        r.put("merekam", RekamService.merekam());
        r.put("dijeda", RekamService.dijeda());
        r.put("durasiMs", RekamService.durasiMs());
        call.resolve(r);
    }

    /** Kirim berkas suara ke aplikasi Gemini. Bila Gemini tidak menerimanya, tampilkan pilihan aplikasi. */
    @PluginMethod
    public void bagikanKeGemini(PluginCall call) {
        String jalur = call.getString("jalur");
        String teks = call.getString("teks", "");
        String mime = call.getString("mime", "audio/mp4");
        if (jalur == null) { call.reject("Berkas tidak ada"); return; }
        try {
            File f = new File(Uri.parse(jalur).getPath());
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
            Intent kirim = new Intent(Intent.ACTION_SEND);
            kirim.setType(mime);
            kirim.putExtra(Intent.EXTRA_STREAM, uri);
            kirim.putExtra(Intent.EXTRA_TEXT, teks);
            kirim.setClipData(ClipData.newRawUri("rekaman", uri));
            kirim.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

            JSObject r = new JSObject();
            Intent keGemini = new Intent(kirim);
            keGemini.setPackage(PAKET_GEMINI);
            try {
                getActivity().startActivity(keGemini);
                r.put("ke", "gemini");
            } catch (ActivityNotFoundException e) {
                Intent pilih = Intent.createChooser(kirim, "Kirim rekaman ke Gemini");
                pilih.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                getActivity().startActivity(pilih);
                r.put("ke", "pilihan");
            }
            call.resolve(r);
        } catch (Exception e) {
            call.reject("Tidak bisa membagikan rekaman: " + e.getMessage());
        }
    }
}
