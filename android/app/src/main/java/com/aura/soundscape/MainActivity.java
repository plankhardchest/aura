package com.aura.soundscape;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

public class MainActivity extends Activity implements SensorEventListener {
    private FrameLayout rootContainer;
    private AuraWebView webView;
    private SensorManager sensorManager;
    private Sensor accelerometer;

    private float lastX = 0f;
    private float lastY = 0f;
    private float lastZ = 0f;
    private boolean hasAccelSample = false;
    private long lastShakeTimestamp = 0L;

    private static final int REQ_PICK_AUDIO = 202;
    private ValueCallback<Uri[]> pendingFileCallback;

    private volatile boolean keepBackgroundActive = false;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        if (window != null) {
            window.setStatusBarColor(Color.parseColor("#07090E"));
            window.setNavigationBarColor(Color.parseColor("#07090E"));
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
        }

        // Request notification permission on Android 13+ so Foreground Service status pill is visible
        if (Build.VERSION.SDK_INT >= 33) {
            if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 101);
            }
        }

        sensorManager = (SensorManager) getSystemService(Context.SENSOR_SERVICE);
        if (sensorManager != null) {
            accelerometer = sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        }

        webView = new AuraWebView(this);
        webView.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));
        webView.setBackgroundColor(Color.parseColor("#07090E"));
        webView.setVerticalScrollBarEnabled(true);
        webView.setHorizontalScrollBarEnabled(false);
        webView.setScrollContainer(true);
        webView.setOverScrollMode(View.OVER_SCROLL_IF_CONTENT_SCROLLS);
        webView.setFocusable(true);
        webView.setFocusableInTouchMode(true);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        // Disable raw filesystem traversal while keeping android_asset & system audio picker content:// access (Google Play ASI compliant)
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setTextZoom(100);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, android.webkit.WebResourceRequest request) {
                Uri url = request != null ? request.getUrl() : null;
                if (url != null && "file".equals(url.getScheme())
                        && url.getPath() != null && url.getPath().startsWith("/android_asset/")) {
                    return false;
                }
                return true;
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> filePathCallback, FileChooserParams fileChooserParams) {
                if (pendingFileCallback != null) {
                    pendingFileCallback.onReceiveValue(null);
                }
                pendingFileCallback = filePathCallback;
                try {
                    Intent pickIntent = new Intent(Intent.ACTION_GET_CONTENT);
                    pickIntent.addCategory(Intent.CATEGORY_OPENABLE);
                    pickIntent.setType("audio/*");
                    startActivityForResult(Intent.createChooser(pickIntent, "Choose Wake Audio File"), REQ_PICK_AUDIO);
                    return true;
                } catch (Exception e) {
                    pendingFileCallback = null;
                    return false;
                }
            }
        });
        webView.addJavascriptInterface(new AuraNativeBridge(), "AuraNative");

        rootContainer = new FrameLayout(this);
        rootContainer.setBackgroundColor(Color.parseColor("#07090E"));
        rootContainer.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));

        rootContainer.setOnApplyWindowInsetsListener((v, insets) -> {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsets.CONSUMED;
            } else {
                v.setPadding(
                        insets.getSystemWindowInsetLeft(),
                        insets.getSystemWindowInsetTop(),
                        insets.getSystemWindowInsetRight(),
                        insets.getSystemWindowInsetBottom()
                );
                return insets.consumeSystemWindowInsets();
            }
        });

        setContentView(rootContainer);
        webView.loadUrl("file:///android_asset/index.html");
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_PICK_AUDIO) {
            if (pendingFileCallback != null) {
                Uri[] results = null;
                if (resultCode == Activity.RESULT_OK && data != null && data.getData() != null) {
                    results = new Uri[]{data.getData()};
                }
                pendingFileCallback.onReceiveValue(results);
                pendingFileCallback = null;
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
            webView.resumeTimers();
        }
        if (sensorManager != null && accelerometer != null) {
            sensorManager.registerListener(this, accelerometer, SensorManager.SENSOR_DELAY_UI);
        }
    }

    @Override
    protected void onPause() {
        if (sensorManager != null) {
            sensorManager.unregisterListener(this);
        }
        // Only suspend WebView timers if neither ambient audio nor alarms are active
        if (webView != null && !keepBackgroundActive) {
            webView.onPause();
        }
        super.onPause();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (keepBackgroundActive) {
            // Minimize to home screen rather than destroying active ambient audio / armed alarms
            moveTaskToBack(true);
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        try {
            Intent stopIntent = new Intent(this, AuraKeepAliveService.class);
            stopIntent.setAction(AuraKeepAliveService.ACTION_STOP);
            startService(stopIntent);
        } catch (Exception ignored) {
        }
        if (webView != null) {
            webView.destroy();
        }
        super.onDestroy();
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        if (event == null || event.sensor.getType() != Sensor.TYPE_ACCELEROMETER) return;
        float x = event.values[0];
        float y = event.values[1];
        float z = event.values[2];

        if (hasAccelSample) {
            float delta = Math.abs(x - lastX) + Math.abs(y - lastY) + Math.abs(z - lastZ);
            long now = System.currentTimeMillis();
            if (delta > 13.5f && (now - lastShakeTimestamp) > 135L) {
                lastShakeTimestamp = now;
                if (webView != null) {
                    webView.post(() -> webView.evaluateJavascript(
                            "window.onAuraNativeShake && window.onAuraNativeShake();", null
                    ));
                }
            }
        }

        lastX = x;
        lastY = y;
        lastZ = z;
        hasAccelSample = true;
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {
    }

    public class AuraNativeBridge {
        @JavascriptInterface
        public void vibrate(int durationMs) {
            try {
                Vibrator vib = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                if (vib != null && vib.hasVibrator()) {
                    int clamped = Math.max(5, Math.min(800, durationMs));
                    vib.vibrate(VibrationEffect.createOneShot(clamped, VibrationEffect.DEFAULT_AMPLITUDE));
                }
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public void setSystemBarTheme(final String themeName) {
            runOnUiThread(() -> {
                Window w = getWindow();
                if (w == null) return;
                int color = Color.parseColor("#07090E");
                if ("light".equals(themeName)) {
                    color = Color.parseColor("#EEF2F9");
                } else if ("dim".equals(themeName)) {
                    color = Color.BLACK;
                }
                w.setStatusBarColor(color);
                w.setNavigationBarColor(color);
                if (rootContainer != null) {
                    rootContainer.setBackgroundColor(color);
                }
                if (webView != null) {
                    webView.setBackgroundColor(color);
                }
            });
        }

        @JavascriptInterface
        public void setKeepScreenOn(final boolean enabled) {
            runOnUiThread(() -> {
                Window w = getWindow();
                if (w == null) return;
                if (enabled) {
                    w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                } else {
                    w.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
            });
        }

        @JavascriptInterface
        public void setScreenBrightness(final float brightness) {
            runOnUiThread(() -> {
                Window w = getWindow();
                if (w == null) return;
                WindowManager.LayoutParams lp = w.getAttributes();
                if (brightness < 0f) {
                    lp.screenBrightness = WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE;
                } else {
                    lp.screenBrightness = Math.max(0.02f, Math.min(1.0f, brightness));
                }
                w.setAttributes(lp);
            });
        }

        @JavascriptInterface
        @SuppressWarnings("deprecation")
        public void wakeScreenForAlarm() {
            runOnUiThread(() -> {
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                        setShowWhenLocked(true);
                        setTurnScreenOn(true);
                    }
                    Window w = getWindow();
                    if (w != null) {
                        w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                                | WindowManager.LayoutParams.FLAG_ALLOW_LOCK_WHILE_SCREEN_ON);
                    }
                    PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                    if (pm != null && !pm.isInteractive()) {
                        PowerManager.WakeLock screenLock = pm.newWakeLock(
                                PowerManager.SCREEN_BRIGHT_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP,
                                "AURA::AlarmScreenWake"
                        );
                        screenLock.acquire(10000L);
                    }
                } catch (Exception ignored) {
                }
            });
        }

        @JavascriptInterface
        public void updateServiceState(final boolean isPlaying, final boolean hasArmedAlarm, final String summary) {
            final boolean shouldStayActive = isPlaying || hasArmedAlarm;
            keepBackgroundActive = shouldStayActive;

            runOnUiThread(() -> {
                if (webView != null) {
                    webView.setKeepActiveInBackground(shouldStayActive);
                }
                try {
                    Intent svc = new Intent(MainActivity.this, AuraKeepAliveService.class);
                    if (shouldStayActive) {
                        svc.setAction(AuraKeepAliveService.ACTION_START_OR_UPDATE);
                        svc.putExtra(AuraKeepAliveService.EXTRA_SUMMARY, summary != null ? summary : "Active");
                        startForegroundService(svc);
                    } else {
                        svc.setAction(AuraKeepAliveService.ACTION_STOP);
                        startService(svc);
                    }
                } catch (Exception ignored) {
                }
            });
        }
    }
}
