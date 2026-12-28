package com.aura.soundscape;

import android.content.Context;
import android.view.View;
import android.webkit.WebView;

public class AuraWebView extends WebView {
    private volatile boolean keepActiveInBackground = false;

    public AuraWebView(Context context) {
        super(context);
    }

    public void setKeepActiveInBackground(boolean keepActive) {
        this.keepActiveInBackground = keepActive;
    }

    @Override
    protected void onWindowVisibilityChanged(int visibility) {
        if (visibility != View.VISIBLE && keepActiveInBackground) {
            // Keep Web Audio synthesizer & JS alarm timer running when screen turns off
            super.onWindowVisibilityChanged(View.VISIBLE);
        } else {
            super.onWindowVisibilityChanged(visibility);
        }
    }
}
