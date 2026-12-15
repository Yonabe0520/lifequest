package io.github.yonabe0520.lifequest;

import android.content.ActivityNotFoundException;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowInsets;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.Toast;

import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewClientCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Collections;

public final class MainActivity extends ComponentActivity {
    private static final String ORIGIN = "https://appassets.androidplatform.net";
    private static final String START_PAGE = ORIGIN + "/assets/site/index.html";
    private WebView webView;
    private ValueCallback<Uri[]> fileCallback;
    private String pendingBackup;
    private final ActivityResultLauncher<String[]> openBackupPicker = registerForActivityResult(
        new ActivityResultContracts.OpenDocument(), this::completeFileSelection);
    private final ActivityResultLauncher<String> saveBackupPicker = registerForActivityResult(
        new ActivityResultContracts.CreateDocument("application/json"), this::completeBackupExport);

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        FrameLayout content = new FrameLayout(this);
        int background = Color.rgb(17, 18, 22);
        content.setBackgroundColor(background);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            getWindow().setStatusBarContrastEnforced(false);
            getWindow().setNavigationBarContrastEnforced(false);
            content.setOnApplyWindowInsetsListener((view, insets) -> {
                int types = WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime();
                Insets padding = insets.getInsets(types);
                view.setPadding(padding.left, padding.top, padding.right, padding.bottom);
                return WindowInsets.CONSUMED;
            });
        }

        webView = new WebView(this);
        webView.setBackgroundColor(background);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);

        WebViewAssetLoader assets = new WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
            .build();
        webView.setWebViewClient(new WebViewClientCompat() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                WebResourceResponse response = assets.shouldInterceptRequest(request.getUrl());
                if (response != null) return response;
                InputStream empty = new ByteArrayInputStream(new byte[0]);
                return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", Collections.emptyMap(), empty);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !START_PAGE.equals(request.getUrl().toString());
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try {
                    openBackupPicker.launch(new String[] { "application/json", "text/plain", "application/octet-stream" });
                } catch (ActivityNotFoundException error) {
                    completeFileSelection(null);
                    notice("ファイルを選択できませんでした。");
                }
                return true;
            }
        });

        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(webView, "LifeQuestBackup", Collections.singleton(ORIGIN),
                (view, message, origin, mainFrame, reply) -> {
                    if (mainFrame && message.getData() != null) saveBackup(message.getData());
                });
        }
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                navigateBack();
            }
        });

        content.addView(webView, new FrameLayout.LayoutParams(-1, -1));
        setContentView(content);
        webView.loadUrl(START_PAGE);
    }

    private void saveBackup(String contents) {
        if (pendingBackup != null) return;
        pendingBackup = contents;
        String today = LocalDate.now(ZoneId.of("Asia/Tokyo")).toString();
        try {
            saveBackupPicker.launch("lifequest-backup-" + today + ".json");
        } catch (ActivityNotFoundException error) {
            pendingBackup = null;
            notice("保存先を選択できませんでした。");
        }
    }

    private void completeBackupExport(Uri selected) {
        String backup = pendingBackup;
        pendingBackup = null;
        if (selected != null && backup != null) {
            new Thread(() -> writeBackup(selected, backup), "lifequest-backup").start();
        }
    }

    private void completeFileSelection(Uri selected) {
        if (fileCallback == null) return;
        ValueCallback<Uri[]> callback = fileCallback;
        fileCallback = null;
        callback.onReceiveValue(selected == null ? null : new Uri[] { selected });
    }

    private void writeBackup(Uri destination, String contents) {
        try (OutputStream output = getContentResolver().openOutputStream(destination, "wt")) {
            if (output == null) throw new IOException("Backup destination is unavailable");
            output.write(contents.getBytes(StandardCharsets.UTF_8));
        } catch (IOException | SecurityException error) {
            runOnUiThread(() -> notice("バックアップを書き出せませんでした。"));
            return;
        }
        runOnUiThread(() -> notice("バックアップを保存しました。"));
    }

    private void navigateBack() {
        webView.evaluateJavascript("typeof handleAndroidBack === 'function' && handleAndroidBack()", handled -> {
            if (!"true".equals(handled) && !isFinishing()) moveTaskToBack(true);
        });
    }

    private void notice(String text) {
        Toast.makeText(this, text, Toast.LENGTH_SHORT).show();
    }
}
