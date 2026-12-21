package com.wadi.inventory;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.ContentValues;
import android.graphics.Color;
import android.hardware.biometrics.BiometricPrompt;
import android.hardware.fingerprint.FingerprintManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;

public class MainActivity extends Activity {

    private WebView web;
    private ValueCallback<Uri[]> fileCallback;
    private Uri cameraUri;
    private static final int REQ_FILE = 1001;
    private static final int REQ_EXPORT = 1002;
    private static final int REQ_IMPORT = 1003;

    private File dataFile() { return new File(getFilesDir(), "data.json"); }
    private File photosDir() {
        File d = new File(getFilesDir(), "photos");
        if (!d.exists()) d.mkdirs();
        return d;
    }
    private File photoFile(String id) { return new File(photosDir(), id + ".jpg"); }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Window w = getWindow();
        w.setStatusBarColor(Color.parseColor("#f6f3ef"));
        w.setNavigationBarColor(Color.parseColor("#ffffff"));
        if (Build.VERSION.SDK_INT >= 23) {
            w.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
        }
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setTextZoom(100);
        s.setMediaPlaybackRequiresUserGesture(false);
        web.setBackgroundColor(Color.parseColor("#f6f3ef"));
        web.setWebViewClient(new WebViewClient());
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = cb;
                openImageChooser();
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "WadiNative");
        setContentView(web);
        web.loadUrl("file:///android_asset/www/index.html");
    }

    private void openImageChooser() {
        Intent gallery = new Intent(Intent.ACTION_GET_CONTENT);
        gallery.addCategory(Intent.CATEGORY_OPENABLE);
        gallery.setType("image/*");
        Intent chooser = Intent.createChooser(gallery, "صورة الفاتورة");
        try {
            ContentValues cv = new ContentValues();
            cv.put(MediaStore.Images.Media.DISPLAY_NAME, "wadi_" + System.currentTimeMillis() + ".jpg");
            cv.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
            cameraUri = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, cv);
            if (cameraUri != null) {
                Intent cam = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                cam.putExtra(MediaStore.EXTRA_OUTPUT, cameraUri);
                chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[]{cam});
            }
        } catch (Exception ignored) { }
        startActivityForResult(chooser, REQ_FILE);
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == REQ_FILE) {
            Uri[] out = null;
            if (res == RESULT_OK) {
                Uri picked = (data != null) ? data.getData() : null;
                if (picked != null) out = new Uri[]{picked};
                else if (cameraUri != null) out = new Uri[]{cameraUri};
            }
            if (fileCallback != null) { fileCallback.onReceiveValue(out); fileCallback = null; }
            cameraUri = null;
            return;
        }
        if (req == REQ_EXPORT) {
            if (res == RESULT_OK && data != null && data.getData() != null) writeZip(data.getData());
            else js("window.onExport(false,'اتلغت')");
            return;
        }
        if (req == REQ_IMPORT) {
            if (res == RESULT_OK && data != null && data.getData() != null) readZip(data.getData());
            else js("window.onImport(false,'اتلغت')");
            return;
        }
        super.onActivityResult(req, res, data);
    }

    private void js(final String code) {
        runOnUiThread(new Runnable() { public void run() { web.evaluateJavascript(code, null); } });
    }

    /* ------------------- backup ------------------- */
    private void writeZip(final Uri target) {
        new Thread(new Runnable() {
            public void run() {
                OutputStream os = null;
                ZipOutputStream zos = null;
                try {
                    os = getContentResolver().openOutputStream(target, "w");
                    zos = new ZipOutputStream(os);
                    byte[] data = readFile(dataFile());
                    if (data == null) data = "{}".getBytes(StandardCharsets.UTF_8);
                    zos.putNextEntry(new ZipEntry("data.json"));
                    zos.write(data);
                    zos.closeEntry();
                    File[] photos = photosDir().listFiles();
                    if (photos != null) {
                        for (File f : photos) {
                            zos.putNextEntry(new ZipEntry("photos/" + f.getName()));
                            zos.write(readFile(f));
                            zos.closeEntry();
                        }
                    }
                    zos.finish();
                    js("window.onExport(true,'')");
                } catch (Exception e) {
                    js("window.onExport(false,'مش عارف أكتب الملف')");
                } finally {
                    try { if (zos != null) zos.close(); } catch (Exception ignored) { }
                    try { if (os != null) os.close(); } catch (Exception ignored) { }
                }
            }
        }).start();
    }

    private void readZip(final Uri source) {
        new Thread(new Runnable() {
            public void run() {
                InputStream is = null;
                ZipInputStream zis = null;
                boolean ok = false;
                try {
                    File tmp = new File(getCacheDir(), "import");
                    deleteTree(tmp); tmp.mkdirs();
                    is = getContentResolver().openInputStream(source);
                    zis = new ZipInputStream(is);
                    ZipEntry e;
                    boolean hasData = false;
                    while ((e = zis.getNextEntry()) != null) {
                        if (e.isDirectory()) continue;
                        String name = e.getName();
                        if (name.contains("..")) continue;
                        if (name.equals("data.json")) {
                            File out = new File(tmp, "data.json");
                            copy(zis, out); hasData = true;
                        } else if (name.startsWith("photos/")) {
                            File out = new File(tmp, "photos/" + new File(name).getName());
                            out.getParentFile().mkdirs();
                            copy(zis, out);
                        } else if (name.endsWith(".json") && !hasData) {
                            File out = new File(tmp, "data.json");
                            copy(zis, out); hasData = true;
                        }
                    }
                    if (hasData) {
                        File src = new File(tmp, "data.json");
                        copyTo(src, dataFile());
                        File photos = new File(tmp, "photos");
                        deleteTree(photosDir());
                        photosDir().mkdirs();
                        File[] list = photos.listFiles();
                        if (list != null) for (File f : list) copyTo(f, photoFile(f.getName().replace(".jpg", "")));
                        ok = true;
                    }
                } catch (Exception ignored) { ok = false; }
                finally {
                    try { if (zis != null) zis.close(); } catch (Exception ignored) { }
                    try { if (is != null) is.close(); } catch (Exception ignored) { }
                }
                js("window.onImport(" + (ok ? "true" : "false") + "," + (ok ? "''" : "'الملف مش نسخة صحيحة'") + ")");
            }
        }).start();
    }

    private static byte[] readFile(File f) {
        if (f == null || !f.exists()) return null;
        FileInputStream in = null;
        try {
            in = new FileInputStream(f);
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
            return bos.toByteArray();
        } catch (Exception e) {
            return null;
        } finally {
            try { if (in != null) in.close(); } catch (Exception ignored) { }
        }
    }
    private static void copy(InputStream in, File out) throws IOException {
        out.getParentFile().mkdirs();
        FileOutputStream os = new FileOutputStream(out);
        byte[] buf = new byte[8192];
        int n;
        try { while ((n = in.read(buf)) > 0) os.write(buf, 0, n); } finally { os.close(); }
    }
    private static void copyTo(File src, File dst) throws IOException {
        FileInputStream in = new FileInputStream(src);
        try { copy(in, dst); } finally { in.close(); }
    }
    private static void deleteTree(File f) {
        if (f == null || !f.exists()) return;
        if (f.isDirectory()) { File[] kids = f.listFiles(); if (kids != null) for (File k : kids) deleteTree(k); }
        f.delete();
    }

    /* ------------------- biometric ------------------- */
    private boolean biometricReady() {
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                android.hardware.biometrics.BiometricManager bm = getSystemService(android.hardware.biometrics.BiometricManager.class);
                return bm != null && bm.canAuthenticate() == android.hardware.biometrics.BiometricManager.BIOMETRIC_SUCCESS;
            } else if (Build.VERSION.SDK_INT >= 28) {
                return getPackageManager().hasSystemFeature(android.content.pm.PackageManager.FEATURE_FINGERPRINT);
            } else if (Build.VERSION.SDK_INT >= 23) {
                FingerprintManager fm = (FingerprintManager) getSystemService(FINGERPRINT_SERVICE);
                return fm != null && fm.isHardwareDetected() && fm.hasEnrolledFingerprints();
            }
        } catch (Exception ignored) { }
        return false;
    }

    private void askFingerprint() {
        try {
            if (Build.VERSION.SDK_INT >= 28) {
                BiometricPrompt bp = new BiometricPrompt.Builder(this)
                        .setTitle("فتح التطبيق")
                        .setSubtitle("حط صباعك على البصمة")
                        .setNegativeButton("إلغاء", getMainExecutor(), new android.content.DialogInterface.OnClickListener() {
                            public void onClick(android.content.DialogInterface d, int i) { js("window.onBio && window.onBio(false)"); }
                        }).build();
                bp.authenticate(new CancellationSignal(), getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                    @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) { js("window.onBio && window.onBio(true)"); }
                    @Override public void onAuthenticationFailed() { }
                    @Override public void onAuthenticationError(int code, CharSequence msg) { js("window.onBio && window.onBio(false)"); }
                });
            } else if (Build.VERSION.SDK_INT >= 23) {
                FingerprintManager fm = (FingerprintManager) getSystemService(FINGERPRINT_SERVICE);
                if (fm == null) { js("window.onBio && window.onBio(false)"); return; }
                fm.authenticate(null, new CancellationSignal(), 0, new FingerprintManager.AuthenticationCallback() {
                    @Override public void onAuthenticationSucceeded(FingerprintManager.AuthenticationResult r) { js("window.onBio && window.onBio(true)"); }
                    @Override public void onAuthenticationError(int c, CharSequence m) { js("window.onBio && window.onBio(false)"); }
                }, null);
            } else {
                js("window.onBio && window.onBio(false)");
            }
        } catch (Exception e) {
            js("window.onBio && window.onBio(false)");
        }
    }

    /* ------------------- bridge ------------------- */
    public class Bridge {
        @JavascriptInterface
        public String loadData() {
            byte[] b = readFile(dataFile());
            return b == null ? "" : new String(b, StandardCharsets.UTF_8);
        }
        @JavascriptInterface
        public void saveData(String json) {
            try {
                FileOutputStream os = new FileOutputStream(dataFile());
                os.write(json.getBytes(StandardCharsets.UTF_8));
                os.close();
            } catch (Exception ignored) { }
        }
        @JavascriptInterface
        public void savePhoto(String id, String base64) {
            try {
                byte[] bytes = android.util.Base64.decode(base64, android.util.Base64.DEFAULT);
                FileOutputStream os = new FileOutputStream(photoFile(id));
                os.write(bytes);
                os.close();
            } catch (Exception ignored) { }
        }
        @JavascriptInterface
        public String loadPhoto(String id) {
            byte[] b = readFile(photoFile(id));
            return b == null ? "" : android.util.Base64.encodeToString(b, android.util.Base64.NO_WRAP);
        }
        @JavascriptInterface
        public void deletePhoto(String id) { photoFile(id).delete(); }

        @JavascriptInterface
        public void exportBackup() {
            String stamp = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
            Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.setType("application/zip");
            i.putExtra(Intent.EXTRA_TITLE, "wadi-backup-" + stamp + ".zip");
            runOnUiThread(new Runnable() { public void run() { startActivityForResult(i, REQ_EXPORT); } });
        }
        @JavascriptInterface
        public void importBackup() {
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.setType("*/*");
            runOnUiThread(new Runnable() { public void run() { startActivityForResult(i, REQ_IMPORT); } });
        }
        @JavascriptInterface
        public String isBiometricReady() { return biometricReady() ? "1" : "0"; }
        @JavascriptInterface
        public void requestFingerprint() { runOnUiThread(new Runnable() { public void run() { askFingerprint(); } }); }
        @JavascriptInterface
        public void toast(final String msg) {
            runOnUiThread(new Runnable() { public void run() { Toast.makeText(MainActivity.this, msg, Toast.LENGTH_SHORT).show(); } });
        }
        @JavascriptInterface
        public String version() { return "1.0"; }
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("(window.handleBack && window.handleBack()) ? '1' : '0'", new ValueCallback<String>() {
            public void onReceiveValue(String value) {
                if (value == null || !value.contains("1")) {
                    MainActivity.super.onBackPressed();
                }
            }
        });
    }
}
