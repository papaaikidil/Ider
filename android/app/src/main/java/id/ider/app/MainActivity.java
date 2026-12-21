package id.ider.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(RekamLatarPlugin.class); // perekam latar buatan sendiri, harus sebelum super.onCreate
        super.onCreate(savedInstanceState);
    }
}
