package com.promptercamera.app;

import android.Manifest;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.webkit.WebViewAssetLoader;

import java.io.IOException;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;

/** Shows the bundled web app, gives it the camera and microphone, and saves its videos to the gallery. */
public class MainActivity extends ComponentActivity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/assets/web/index.html";

    private WebView web;
    private PermissionRequest asked;
    private ValueCallback<Uri[]> fileAsked;
    private ActivityResultLauncher<String[]> permissions;
    private ActivityResultLauncher<String[]> files;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        permissions = registerForActivityResult(new ActivityResultContracts.RequestMultiplePermissions(), r -> answer());
        files = registerForActivityResult(new ActivityResultContracts.OpenDocument(), uri -> {
            if (fileAsked != null) fileAsked.onReceiveValue(uri == null ? null : new Uri[]{uri});
            fileAsked = null;
        });

        WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
        web = new WebView(this);
        web.setBackgroundColor(0xff000000);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        web.addJavascriptInterface(new Bridge(), "AndroidBridge");

        WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .setDomain(HOST)
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return loader.shouldInterceptRequest(r.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if (HOST.equals(r.getUrl().getHost())) return false;
                // Only the bundled page may run here, because it can reach the bridge
                if ("https".equals(r.getUrl().getScheme())) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl()));
                    } catch (RuntimeException ignored) {
                    }
                }
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                if (!HOST.equals(request.getOrigin().getHost())) {
                    request.deny();
                    return;
                }
                asked = request;
                List<String> need = new ArrayList<>();
                for (String p : wanted()) if (!has(p)) need.add(p);
                if (need.isEmpty()) answer();
                else permissions.launch(need.toArray(new String[0]));
            }

            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileAsked != null) fileAsked.onReceiveValue(null);
                fileAsked = cb;
                files.launch(new String[]{"text/*"});
                return true;
            }
        });

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xff1d1c20);
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, all) -> {
            Insets i = all.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            v.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsetsCompat.CONSUMED;
        });

        // The page adds a history entry for an open panel, so Back closes the panel first
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (web.canGoBack()) web.goBack();
                else finish();
            }
        });
        web.loadUrl(HOME);
    }

    private String[] wanted() {
        return Build.VERSION.SDK_INT >= 31
                ? new String[]{Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO, Manifest.permission.BLUETOOTH_CONNECT}
                : new String[]{Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO};
    }

    private boolean has(String p) {
        return checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED;
    }

    /** Bluetooth is optional. Without the camera or the microphone, the page explains what to do. */
    private void answer() {
        PermissionRequest r = asked;
        asked = null;
        if (r == null) return;
        boolean ok = true;
        for (String x : r.getResources()) {
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(x)) ok &= has(Manifest.permission.CAMERA);
            else if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(x)) ok &= has(Manifest.permission.RECORD_AUDIO);
            else ok = false;
        }
        if (ok) r.grant(r.getResources());
        else r.deny();
    }

    @Override
    protected void onPause() {
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }

    /** Called by the page on a background thread. Each call returns "" or a message to show. */
    private class Bridge {
        private Uri uri;
        private OutputStream out;

        @JavascriptInterface
        public synchronized String begin(String name, String mime) {
            drop();
            ContentValues v = new ContentValues();
            v.put(MediaStore.Video.Media.DISPLAY_NAME, name);
            v.put(MediaStore.Video.Media.MIME_TYPE, mime);
            v.put(MediaStore.Video.Media.RELATIVE_PATH, "Movies/Prompter Camera");
            v.put(MediaStore.Video.Media.IS_PENDING, 1);
            try {
                uri = getContentResolver().insert(MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), v);
                if (uri != null) out = getContentResolver().openOutputStream(uri);
            } catch (IOException | RuntimeException e) {
                drop();
            }
            return out == null ? "The gallery didn’t accept it." : "";
        }

        @JavascriptInterface
        public synchronized String chunk(String base64) {
            if (out == null) return "Try again.";
            try {
                out.write(Base64.decode(base64, Base64.DEFAULT));
                return "";
            } catch (IOException | RuntimeException e) {
                drop();
                return "Check that the phone has free space.";
            }
        }

        @JavascriptInterface
        public synchronized String end() {
            if (out == null) return "Try again.";
            try {
                out.close();
                out = null;
                ContentValues v = new ContentValues();
                v.put(MediaStore.Video.Media.IS_PENDING, 0);
                getContentResolver().update(uri, v, null, null);
                uri = null;
                return "";
            } catch (IOException | RuntimeException e) {
                drop();
                return "Check that the phone has free space.";
            }
        }

        private void drop() {
            try {
                if (out != null) out.close();
            } catch (IOException ignored) {
            }
            if (uri != null) getContentResolver().delete(uri, null, null);
            out = null;
            uri = null;
        }
    }
}
