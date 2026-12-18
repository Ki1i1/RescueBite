package id.rescuebite.student;

import android.app.Activity;
import android.app.AlertDialog;
import android.os.Bundle;
import android.net.Uri;
import android.graphics.Color;
import android.view.View;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.util.*;

/** Bundled React UI on a restricted HTTPS origin; no JavaScript/native bridge. */
public final class MainActivity extends Activity {
 private static final String HOST = "app.rescuebite.local";
 private WebView web;
 private String endpoint;
 private String clearHistoryOnUrl;
 @Override public void onCreate(Bundle saved) {
  super.onCreate(saved);
  endpoint = getPreferences(MODE_PRIVATE).getString("api", BuildConfig.API_URL);
  LinearLayout root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL); root.setBackgroundColor(Color.rgb(250,249,246));
  root.setOnApplyWindowInsetsListener((v, insets) -> { v.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom()); return insets; });
  if (BuildConfig.DEBUG) {
   LinearLayout bar = new LinearLayout(this); bar.setPadding(12,0,12,0);
   TextView label = new TextView(this); label.setText(R.string.debug_title); label.setTextColor(Color.rgb(36,77,56)); label.setGravity(17); bar.addView(label,new LinearLayout.LayoutParams(0,dp(44),1));
   Button refresh = new Button(this); refresh.setText(R.string.reload); refresh.setTextSize(11); refresh.setOnClickListener(v -> web.reload()); bar.addView(refresh,new LinearLayout.LayoutParams(-2,dp(44)));
   Button setup = new Button(this); setup.setText(R.string.server); setup.setTextSize(11); setup.setOnClickListener(v -> configure()); bar.addView(setup,new LinearLayout.LayoutParams(-2,dp(44))); root.addView(bar);
  }
  web = new WebView(this); root.addView(web,new LinearLayout.LayoutParams(-1,0,1)); setContentView(root);
  WebSettings settings=web.getSettings(); settings.setJavaScriptEnabled(true); settings.setDomStorageEnabled(true); settings.setAllowFileAccess(false); settings.setAllowContentAccess(false); settings.setSafeBrowsingEnabled(true);
  settings.setMixedContentMode(BuildConfig.DEBUG ? WebSettings.MIXED_CONTENT_ALWAYS_ALLOW : WebSettings.MIXED_CONTENT_NEVER_ALLOW);
  WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
  CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
  web.setWebViewClient(new WebViewClient(){
   @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) { Uri u=request.getUrl(); return !("https".equals(u.getScheme()) && HOST.equals(u.getHost())); }
   @Override public void onPageFinished(WebView view, String url) {
    if (url.equals(clearHistoryOnUrl)) {
     view.clearHistory();
     clearHistoryOnUrl = null;
    }
   }
   @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest request){
    Uri u=request.getUrl(); if(!HOST.equals(u.getHost())) return null;
    if(!"https".equals(u.getScheme())) return missing();
    String path=u.getPath(); if(path==null || path.equals("/")) path="/index.html";
    if(path.contains("..") || path.contains("\\") || !(path.equals("/index.html") || path.startsWith("/assets/") || path.equals("/favicon.svg"))) return missing();
    String mime=path.endsWith(".js")?"application/javascript":path.endsWith(".css")?"text/css":path.endsWith(".svg")?"image/svg+xml":path.endsWith(".png")?"image/png":path.endsWith(".woff2")?"font/woff2":"text/html";
    try { return new WebResourceResponse(mime,"UTF-8",200,"OK",Collections.singletonMap("X-Content-Type-Options","nosniff"),getAssets().open("www"+path)); } catch(IOException e){return missing();}
   }
  });
  if (android.os.Build.VERSION.SDK_INT >= 33) {
   getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, () -> {if(web.canGoBack())web.goBack();else finish();});
  }
  if(endpoint.trim().isEmpty()) configure(); else load();
 }
 private int dp(int value){return Math.round(value*getResources().getDisplayMetrics().density);}
 private WebResourceResponse missing(){return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));}
 private String startUrl() {
  return "https://" + HOST + "/index.html?api=" + Uri.encode(endpoint);
 }
 private void load() { web.loadUrl(startUrl()); }
 private void configure(){
  EditText input = new EditText(this); input.setSingleLine(true); input.setInputType(17); input.setText(endpoint); input.setHint("https://server-kampus.example/api");
  AlertDialog dialog=new AlertDialog.Builder(this).setTitle("Alamat server RescueBite").setMessage(BuildConfig.DEBUG?"Untuk USB/emulator: jalankan adb reverse tcp:3100 tcp:3100, lalu gunakan http://127.0.0.1:3100/api. Mengganti server mengeluarkan akun di perangkat ini.":"Masukkan alamat HTTPS dari pengelola kampus.").setView(input).setPositiveButton("Simpan",null).setNegativeButton("Batal",null).create();
  dialog.setOnShowListener(d -> dialog.getButton(-1).setOnClickListener(v -> {
   String value=input.getText().toString().trim().replaceAll("/+$",""); Uri u=Uri.parse(value);
   boolean local="127.0.0.1".equals(u.getHost()) || "10.0.2.2".equals(u.getHost()) || "localhost".equals(u.getHost());
   if(u.getHost()==null || u.getUserInfo()!=null || u.getQuery()!=null || u.getFragment()!=null || !("https".equals(u.getScheme()) || (BuildConfig.DEBUG && local && "http".equals(u.getScheme()))) || !value.endsWith("/api")){input.setError("Gunakan HTTPS yang diakhiri /api. HTTP hanya untuk loopback pada debug.");return;}
   if (value.equals(endpoint)) { dialog.dismiss(); return; }
   endpoint = value;
   getPreferences(MODE_PRIVATE).edit().putString("api", endpoint).apply();
   web.evaluateJavascript("localStorage.clear();sessionStorage.clear();", ignored -> {
    web.clearCache(true);
    clearHistoryOnUrl = startUrl();
    load();
   });
   dialog.dismiss();
  }));dialog.show();
 }
 // API 33+ uses the OnBackInvokedDispatcher registered above; this fallback serves API 26-32.
 @android.annotation.SuppressLint("GestureBackNavigation")
 @Override public void onBackPressed(){if(web.canGoBack())web.goBack();else super.onBackPressed();}
 @Override protected void onDestroy(){if(web!=null){web.stopLoading();web.destroy();}super.onDestroy();}
}

