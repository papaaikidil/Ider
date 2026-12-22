package id.ider.app;

import android.app.Activity;
import android.app.PendingIntent;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.Scope;
import java.util.Collections;

/**
 * Izin Google Drive (drive.file) untuk cadangan otomatis di APK.
 * Memakai AuthorizationClient Google Play services: izin diminta sekali, setelah itu token baru
 * didapat diam-diam tanpa jendela (interaktif = false). Cocok untuk cadangan di latar.
 * Butuh klien OAuth "Android" di Google Cloud dengan nama paket id.ider.app dan SHA-1 kunci tanda tangan APK.
 */
@CapacitorPlugin(name = "MasukDrive")
public class MasukDrivePlugin extends Plugin {

    private static final String SCOPE_DRIVE = "https://www.googleapis.com/auth/drive.file";
    private ActivityResultLauncher<IntentSenderRequest> peluncur;
    private PluginCall menunggu;

    @Override
    public void load() {
        peluncur = getActivity().registerForActivityResult(new ActivityResultContracts.StartIntentSenderForResult(), this::hasilIzin);
    }

    @PluginMethod
    public void token(PluginCall call) {
        boolean interaktif = Boolean.TRUE.equals(call.getBoolean("interaktif", false));
        AuthorizationRequest req = AuthorizationRequest.builder()
            .setRequestedScopes(Collections.singletonList(new Scope(SCOPE_DRIVE)))
            .build();
        Identity.getAuthorizationClient(getActivity())
            .authorize(req)
            .addOnSuccessListener(r -> {
                if (r.hasResolution()) {
                    PendingIntent pi = r.getPendingIntent();
                    if (!interaktif || pi == null) {
                        call.reject("Perlu izin Google Drive", "PERLU_IZIN");
                        return;
                    }
                    if (menunggu != null) menunggu.reject("Dibatalkan", "DIBATALKAN");
                    menunggu = call;
                    peluncur.launch(new IntentSenderRequest.Builder(pi).build());
                } else {
                    kirim(call, r);
                }
            })
            .addOnFailureListener(e -> {
                String kode = e instanceof ApiException ? "GOOGLE_" + ((ApiException) e).getStatusCode() : "GAGAL";
                call.reject(e.getMessage() != null ? e.getMessage() : "Google menolak", kode);
            });
    }

    private void hasilIzin(ActivityResult hasil) {
        PluginCall call = menunggu;
        menunggu = null;
        if (call == null) return;
        if (hasil.getResultCode() != Activity.RESULT_OK || hasil.getData() == null) {
            call.reject("Masuk Google dibatalkan", "DIBATALKAN");
            return;
        }
        try {
            kirim(call, Identity.getAuthorizationClient(getActivity()).getAuthorizationResultFromIntent(hasil.getData()));
        } catch (ApiException e) {
            call.reject(e.getMessage() != null ? e.getMessage() : "Google menolak", "GOOGLE_" + e.getStatusCode());
        }
    }

    private void kirim(PluginCall call, AuthorizationResult r) {
        String t = r.getAccessToken();
        if (t == null) {
            call.reject("Google tidak memberi token", "GAGAL");
            return;
        }
        JSObject o = new JSObject();
        o.put("accessToken", t);
        call.resolve(o);
    }
}
