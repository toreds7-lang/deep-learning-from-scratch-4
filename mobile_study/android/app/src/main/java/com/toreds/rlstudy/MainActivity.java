package com.toreds.rlstudy;

import android.app.Activity;
import android.content.pm.ActivityInfo;
import android.graphics.Color;
import android.graphics.Insets;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.HashMap;
import java.util.Map;

/** 앱 안에 든 www/ 를 보여 주는 화면 하나. 모든 요청을 APK 안의 파일로 답하고 네트워크는 쓰지 않는다. */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net", HOME = "https://" + HOST + "/index.html";
    private static final Map<String, String> MIME = new HashMap<>();

    static {
        MIME.put("html", "text/html");
        MIME.put("js", "text/javascript");
        MIME.put("css", "text/css");
        MIME.put("json", "application/json");
        MIME.put("png", "image/png");
        MIME.put("jpeg", "image/jpeg");
        MIME.put("woff2", "font/woff2");
    }

    private WebView web;
    private FrameLayout root;
    private boolean immersive;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.paper));
        getWindow().setDecorFitsSystemWindows(false);
        root.setOnApplyWindowInsetsListener((v, in) -> {
            // 슬라이드를 꽉 채워 볼 때만 화면 끝까지 쓰고, 나머지는 상태 표시줄 · 제스처 막대 · 자판을 피한다
            Insets i = immersive ? Insets.NONE : in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            v.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsets.CONSUMED;
        });

        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setBlockNetworkLoads(true);
        s.setUseWideViewPort(true);
        s.setSupportZoom(true);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        s.setTextZoom(100);                       // 시스템 글자 크기에 따라 슬라이드 배치가 깨지지 않게 한다. 글자 크기는 앱 설정에서 바꾼다
        web.addJavascriptInterface(new Bridge(), "Native");
        web.setWebViewClient(new Assets());
        root.addView(web, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        bars();

        getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, () ->
                web.evaluateJavascript("window.appBack ? appBack() : false", r -> { if (!"true".equals(r)) moveTaskToBack(true); }));
        web.loadUrl(HOME);
    }

    private void bars() {
        WindowInsetsController c = root.getWindowInsetsController();
        if (c == null) return;
        int light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
        c.setSystemBarsAppearance(light, light);
        c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        if (immersive) c.hide(WindowInsets.Type.systemBars()); else c.show(WindowInsets.Type.systemBars());
        root.setBackgroundColor(immersive ? 0xFF2B2019 : getColor(R.color.paper));
        root.requestApplyInsets();
    }

    @Override
    protected void onPause() {
        super.onPause();
        web.onPause();                            // 화면을 떠나면 데모와 자동 재생을 멈춘다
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

    /** 자바스크립트에서 window.Native 로 부른다. 앱 안의 페이지만 열리므로 외부 페이지가 부를 일은 없다. */
    private class Bridge {
        @JavascriptInterface
        public void setImmersive(boolean on) {
            runOnUiThread(() -> { immersive = on; bars(); });
        }

        @JavascriptInterface
        public void rotate(String how) {
            runOnUiThread(() -> setRequestedOrientation("land".equals(how) ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE : ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED));
        }
    }

    private class Assets extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest q) {
            String path = q.getUrl().getPath();
            if (HOST.equals(q.getUrl().getHost()) && path != null && !path.contains("..")) {
                String type = MIME.get(path.substring(path.lastIndexOf('.') + 1));
                try {
                    if (type != null) return new WebResourceResponse(type, type.startsWith("image") || type.startsWith("font") ? null : "utf-8", getAssets().open(path.substring(1)));
                } catch (IOException ignored) {
                    // 아래에서 404 로 답한다
                }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest q) {
            return !HOST.equals(q.getUrl().getHost());     // 바깥 주소는 열지 않는다
        }
    }
}
