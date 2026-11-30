package com.darajati.app;

import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

/** Uses the original HTTPS origin, so its Service Worker, IndexedDB and secure cookies stay intact. */
public final class MainActivity extends ComponentActivity {
    private static final String HOME = BuildConfig.APP_URL;
    private static final int PICK_FILES = 101;
    private WebView web;
    private FrameLayout root;
    private LinearLayout error;
    private ValueCallback<Uri[]> fileCallback;
    private View video;
    private WebChromeClient.CustomViewCallback videoCallback;
    private boolean mainFrameFailed;
    private boolean backPending;

    static boolean isTrusted(Uri uri) {
        if (BuildConfig.DEBUG && "http://10.0.2.2:3002/".equals(HOME) && "http".equals(uri.getScheme()) && "10.0.2.2".equals(uri.getHost()) && uri.getPort() == 3002) return true;
        return "https".equalsIgnoreCase(uri.getScheme()) && (uri.getPort() == -1 || uri.getPort() == 443)
            && "darajati.up.railway.app".equalsIgnoreCase(uri.getHost());
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(13,37,69));
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(), insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
        setContentView(root);
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(-1,-1));
        web.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        WebSettings s = web.getSettings();
        s.setUserAgentString(s.getUserAgentString()+" DarajatiAndroid/"+BuildConfig.VERSION_NAME);
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setSafeBrowsingEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setSupportMultipleWindows(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageStarted(WebView view, String url, Bitmap icon) { mainFrameFailed=false; }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (!request.isForMainFrame()) return false;
                Uri uri = request.getUrl();
                if (isTrusted(uri)) return false;
                openExternal(uri);
                return true;
            }
            @Override public void onPageCommitVisible(WebView view, String url) { if(!mainFrameFailed) hideError(); }
            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError failure) {
                if (request.isForMainFrame()) { mainFrameFailed=true; showError(); }
            }
            // Default TLS handling is retained: certificates are never bypassed.
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (!isTrusted(Uri.parse(view.getUrl() == null ? "" : view.getUrl()))) return false;
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                Intent picker = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                picker.addCategory(Intent.CATEGORY_OPENABLE);
                String[] accepts = params.getAcceptTypes();
                picker.setType("*/*");
                if (accepts.length > 0 && accepts[0] != null && !accepts[0].isEmpty()) picker.putExtra(Intent.EXTRA_MIME_TYPES, accepts);
                picker.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try { startActivityForResult(Intent.createChooser(picker, getString(R.string.choose_file)), PICK_FILES); }
                catch (ActivityNotFoundException exception) { fileCallback.onReceiveValue(null); fileCallback = null; }
                return true;
            }
            @Override public void onShowCustomView(View view, CustomViewCallback callback) {
                if (video != null) { callback.onCustomViewHidden(); return; }
                video=view; videoCallback=callback; web.setVisibility(View.GONE);
                root.addView(video,new FrameLayout.LayoutParams(-1,-1));
            }
            @Override public void onHideCustomView() { closeVideo(); }
        });
        if (state == null || web.restoreState(state) == null) web.loadUrl(HOME);
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() { goBack(); }
        });
    }

    private void openExternal(Uri uri) {
        String scheme = uri.getScheme();
        Intent intent;
        if ("tel".equalsIgnoreCase(scheme)) intent = new Intent(Intent.ACTION_DIAL, uri);
        else if ("https".equalsIgnoreCase(scheme) || "mailto".equalsIgnoreCase(scheme) || "sms".equalsIgnoreCase(scheme)) intent = new Intent(Intent.ACTION_VIEW,uri);
        else return;
        try { startActivity(intent); } catch (ActivityNotFoundException e) { Toast.makeText(this,R.string.no_handler,Toast.LENGTH_SHORT).show(); }
    }

    private void showError() {
        if (error != null) return;
        error=new LinearLayout(this);error.setOrientation(LinearLayout.VERTICAL);error.setGravity(android.view.Gravity.CENTER);error.setPadding(32,32,32,32);error.setBackgroundColor(Color.rgb(244,246,249));
        TextView message=new TextView(this);message.setText(R.string.connection_error);message.setTextSize(18);message.setGravity(android.view.Gravity.CENTER);error.addView(message);
        Button retry=new Button(this);retry.setText(R.string.retry);retry.setOnClickListener(v->{hideError();web.loadUrl(HOME);});error.addView(retry);
        root.addView(error,new FrameLayout.LayoutParams(-1,-1));
    }
    private void hideError() { if(error!=null){root.removeView(error);error=null;} }
    private void closeVideo() { if(video!=null){root.removeView(video);video=null;web.setVisibility(View.VISIBLE);videoCallback.onCustomViewHidden();videoCallback=null;} }
    private void goBack() {
        if(video!=null){closeVideo();return;}
        if(!isTrusted(Uri.parse(web.getUrl()==null?"":web.getUrl()))){backInHistory();return;}
        if(backPending)return;
        backPending=true;
        // The existing React category tabs and dialogs use state rather than browser history.
        // Activate their original accessible Back/Close controls; do not change the website.
        web.evaluateJavascript("""
            (() => {
                const visible = e => e && e.getClientRects().length > 0 && !e.disabled;
                const click = e => { if(!visible(e)) return false; e.click(); return true; };
                for(const label of ['إغلاق','إغلاق النافذة']) {
                    const close=[...document.querySelectorAll('button[aria-label]')].find(e=>e.getAttribute('aria-label')===label&&visible(e));
                    if(click(close)) return true;
                }
                const headerButtons=[...document.querySelectorAll('header button')];
                if(!window.dispatchEvent(new Event('darajati-native-back',{cancelable:true}))) return true;
                const back=headerButtons.find(e=>['رجوع','العودة للرئيسية','الأقسام'].includes(e.textContent.trim())&&visible(e));
                if(click(back)) return true;
                if([...document.querySelectorAll('header h1')].some(e=>e.textContent.trim()==='الأقسام')) {
                    return click([...document.querySelectorAll('nav button')].find(e=>e.textContent.trim()==='الرئيسية'));
                }
                return false;
            })()
            """, handled -> {
                web.postDelayed(() -> backPending=false,250);
                if(!"true".equals(handled)) backInHistory();
            });
    }
    private void backInHistory() { if(web.canGoBack())web.goBack();else finish(); }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request==PICK_FILES && fileCallback!=null){
            Uri[] selected=null;
            if(result==RESULT_OK && data!=null){
                if(data.getClipData()!=null){selected=new Uri[data.getClipData().getItemCount()];for(int i=0;i<selected.length;i++)selected[i]=data.getClipData().getItemAt(i).getUri();}
                else if(data.getData()!=null)selected=new Uri[]{data.getData()};
                if(selected!=null)for(Uri item:selected)if(!"content".equals(item.getScheme())){selected=null;break;}
            }
            fileCallback.onReceiveValue(selected);fileCallback=null;
        }
    }
    @Override protected void onSaveInstanceState(Bundle state){web.saveState(state);super.onSaveInstanceState(state);}
    @Override protected void onPause(){super.onPause();web.onPause();}
    @Override protected void onResume(){super.onResume();if(web!=null)web.onResume();}
    @Override protected void onDestroy(){if(fileCallback!=null)fileCallback.onReceiveValue(null);closeVideo();root.removeView(web);web.destroy();super.onDestroy();}
}
