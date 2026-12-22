#!/bin/sh
# Native tweaks applied after `npx cap add android` (run from the repo root).
set -e
APP=android/app/src/main
MANIFEST=$APP/AndroidManifest.xml
STYLES=$APP/res/values/styles.xml
ACTIVITY=$APP/java/com/pampam/maiyang/MainActivity.java

# 1) Permissions: GPS for the plot position, storage for the automatic backup on old Android.
sed -i 's#<application#<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />\n    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />\n    <uses-feature android:name="android.hardware.location.gps" android:required="false" />\n    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="29" />\n    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />\n    <application android:requestLegacyExternalStorage="true"#' "$MANIFEST"

# 2) Keyboard: shrink the page above the keyboard instead of sliding it around; portrait only.
sed -i 's#android:name=".MainActivity"#android:name=".MainActivity"\n            android:windowSoftInputMode="adjustResize"\n            android:screenOrientation="portrait"#' "$MANIFEST"

# 3) Android 15 draws apps under the status and navigation bars ("edge-to-edge"), so the bottom
#    buttons sit under the phone's own buttons and shift. Opt out, and use a light theme.
sed -i 's#<style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">#<style name="AppTheme.NoActionBar" parent="Theme.AppCompat.Light.NoActionBar">\n        <item name="android:windowOptOutEdgeToEdgeEnforcement">true</item>\n        <item name="android:statusBarColor">\#2f6b3a</item>\n        <item name="android:navigationBarColor">\#ffffff</item>\n        <item name="android:windowLightNavigationBar">true</item>#' "$STYLES"
sed -i 's#<style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">#<style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">\n        <item name="android:windowOptOutEdgeToEdgeEnforcement">true</item>#' "$STYLES"

# 4) Very large phone font settings blow the layout apart; let text grow at most 15% past normal.
#    Also turn off Android's stretch effect when pulling past the top of the page.
cat > "$ACTIVITY" <<'EOF'
package com.pampam.maiyang;

import android.os.Bundle;
import android.view.View;
import android.webkit.WebSettings;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WebSettings s = getBridge().getWebView().getSettings();
        s.setTextZoom(Math.min(s.getTextZoom(), 115));
        // No stretch effect when pulling past the top or bottom of the page.
        getBridge().getWebView().setOverScrollMode(View.OVER_SCROLL_NEVER);
    }
}
EOF

# checks: fail the build if a tweak did not apply
grep -q ACCESS_FINE_LOCATION "$MANIFEST"
grep -q 'windowSoftInputMode="adjustResize"' "$MANIFEST"
grep -c windowOptOutEdgeToEdgeEnforcement "$STYLES" | grep -q 2
grep -q setTextZoom "$ACTIVITY"
grep -q OVER_SCROLL_NEVER "$ACTIVITY"
echo "android tweaks applied"
